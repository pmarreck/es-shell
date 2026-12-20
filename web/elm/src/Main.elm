port module Main exposing (Model, Msg, main)

import Browser
import Dict exposing (Dict)
import EsPrompt
import Html as H exposing (Html)
import Html.Attributes as A
import Html.Events as Ev
import Invocation
import Json.Decode as D
import Json.Encode as E
import LineEditor
import Run exposing (Event(..), Phase(..))


port perform : E.Value -> Cmd msg


port received : (D.Value -> msg) -> Sub msg


type alias Script =
    { title : String, source : String, description : String, output : String }


type alias Workspace =
    { current : Script
    , scripts : List Script
    , drafts : Dict String String
    , phase : Phase
    , request : Int
    , prompt : LineEditor.Editor
    , columns : Int
    , options : Invocation.Options
    , copy : String
    }


type Model
    = Invalid String
    | WorkspaceReady Workspace


type Msg
    = Incoming D.Value
    | Edit String
    | Configure Invocation.Options
    | Load
    | Select String
    | Example Script
    | Execute
    | Stop
    | Copy
    | Reset


main : Program D.Value Model Msg
main =
    Browser.element
        { init = init
        , view = view
        , update = update
        , subscriptions = always (received Incoming)
        }


init : D.Value -> ( Model, Cmd Msg )
init flags =
    let
        scriptDecoder : D.Decoder Script
        scriptDecoder =
            D.map4 Script
                (D.field "title" D.string)
                (D.field "source" D.string)
                (D.field "description" D.string)
                (D.field "output" D.string)
    in
    case D.decodeValue (D.list scriptDecoder) flags of
        Ok ((playlist :: _) as scripts) ->
            ( WorkspaceReady
                { current = playlist
                , scripts = scripts
                , drafts = Dict.empty
                , phase = Loading
                , request = 0
                , prompt = EsPrompt.empty
                , columns = 32
                , options = Invocation.defaults
                , copy = "Copy code"
                }
            , Cmd.none
            )

        _ ->
            ( Invalid "Could not load the examples. Reload the page or run es locally.", Cmd.none )


source : Workspace -> String
source model =
    Dict.get model.current.title model.drafts |> Maybe.withDefault model.current.source


effect : String -> Int -> String -> Cmd Msg
effect kind request content =
    perform (E.object [ ( "type", E.string kind ), ( "id", E.int request ), ( "text", E.string content ) ])


run : String -> Workspace -> ( Model, Cmd Msg )
run command model =
    let
        program : String
        program =
            if String.isEmpty command then
                source model

            else
                source model ++ "\n" ++ command

        request : Int
        request =
            model.request + 1

        next : Workspace
        next =
            { model | request = request, copy = "Copy code" }
    in
    case Result.map2 Tuple.pair (Run.validate program) (Invocation.encode model.options) of
        Err message ->
            ( WorkspaceReady { next | phase = Failed 1 message }, effect "cancel" model.request "" )

        Ok ( input, options ) ->
            ( WorkspaceReady { next | phase = Running }
            , perform (E.object [ ( "type", E.string "run" ), ( "id", E.int request ), ( "text", E.string input ), ( "options", options ) ])
            )


change : Script -> Workspace -> ( Model, Cmd Msg )
change script model =
    run "" { model | current = script, prompt = EsPrompt.empty, options = Invocation.defaults }


update : Msg -> Model -> ( Model, Cmd Msg )
update msg state =
    case state of
        Invalid _ ->
            ( state, Cmd.none )

        WorkspaceReady model ->
            case msg of
                Incoming raw ->
                    case D.decodeValue Run.eventDecoder raw of
                        Err _ ->
                            ( WorkspaceReady { model | phase = Failed 1 "Invalid response from the browser adapter." }, effect "cancel" model.request "" )

                        Ok event ->
                            receive event model

                Edit input ->
                    ( WorkspaceReady
                        { model
                            | drafts = Dict.insert model.current.title input model.drafts
                            , phase = Edited
                            , copy = "Copy code"
                            , request = model.request + 1
                        }
                    , effect "cancel" model.request ""
                    )

                Configure options ->
                    ( WorkspaceReady { model | phase = Edited, options = options, request = model.request + 1 }
                    , effect "cancel" model.request ""
                    )

                Load ->
                    ( WorkspaceReady { model | phase = Edited, request = model.request + 1 }
                    , Cmd.batch [ effect "cancel" model.request "", effect "read" (model.request + 1) "" ]
                    )

                Execute ->
                    run "" model

                Reset ->
                    change model.current { model | drafts = Dict.remove model.current.title model.drafts }

                Stop ->
                    if model.phase == Running then
                        ( WorkspaceReady { model | phase = Stopped }, effect "cancel" model.request "" )

                    else
                        ( state, Cmd.none )

                Select title ->
                    case List.filter (\script -> script.title == title) model.scripts |> List.head of
                        Just script ->
                            change script model

                        Nothing ->
                            ( state, Cmd.none )

                Example script ->
                    let
                        ( next, command ) =
                            change script model
                    in
                    ( next, Cmd.batch [ command, effect "focusDemo" model.request "" ] )

                Copy ->
                    ( state, effect "copy" model.request (source model) )


receive : Event -> Workspace -> ( Model, Cmd Msg )
receive event model =
    case event of
        Ready ->
            if model.phase == Loading then
                run "" model

            else
                ( WorkspaceReady model, Cmd.none )

        Offline message ->
            ( WorkspaceReady { model | phase = Unavailable message }, effect "cancel" model.request "" )

        Finished request status output ->
            ( WorkspaceReady { model | phase = Run.accept model.request model.phase request status output }, Cmd.none )

        FileRead request ok content ->
            if request /= model.request then
                ( WorkspaceReady model, Cmd.none )

            else if ok then
                update (Edit content) (WorkspaceReady model)

            else
                ( WorkspaceReady { model | phase = Failed 1 content }, Cmd.none )

        Copied request ok ->
            if request /= model.request then
                ( WorkspaceReady model, Cmd.none )

            else if ok then
                ( WorkspaceReady { model | copy = "Copied" }, Cmd.none )

            else
                ( WorkspaceReady { model | copy = "Press Ctrl/Cmd+C" }, effect "selectText" request "" )

        Resized columns ->
            ( WorkspaceReady { model | columns = columns }, Cmd.none )

        Paste data ->
            if model.phase == Running || model.phase == Loading then
                ( WorkspaceReady model, Cmd.none )

            else
                ( WorkspaceReady { model | prompt = LineEditor.paste data model.prompt }, Cmd.none )

        Keys chunk ->
            if model.phase == Running || model.phase == Loading then
                ( WorkspaceReady model, Cmd.none )

            else
                let
                    ( prompt, command ) =
                        EsPrompt.feed chunk model.prompt

                    next : Workspace
                    next =
                        { model | prompt = prompt }
                in
                case command of
                    [ line ] ->
                        run line next

                    [] ->
                        ( WorkspaceReady next, Cmd.none )

                    _ ->
                        ( WorkspaceReady { next | phase = Failed 1 "Enter one command at a time." }, Cmd.none )


inline : String -> List (Html msg)
inline prose =
    String.split "`" prose
        |> List.indexedMap
            (\index segment ->
                if modBy 2 index == 0 then
                    H.text segment

                else
                    H.code [] [ H.text segment ]
            )


named : String -> H.Attribute msg
named label =
    A.attribute "aria-label" label


exampleView : Script -> Html Msg
exampleView script =
    H.article []
        [ H.h3 [] [ H.text script.title ]
        , H.p [] (inline script.description)
        , H.pre [] [ H.code [] [ H.text script.source ] ]
        , H.pre [] [ H.samp [] [ H.text script.output ] ]
        , H.button [ named ("Load and run " ++ script.title), Ev.onClick (Example script) ] [ H.text "Load and run ↑" ]
        ]


shortcut : H.Attribute Msg
shortcut =
    Ev.preventDefaultOn "keydown"
        (D.map3 (\key ctrl meta -> key == "Enter" && (ctrl || meta))
            (D.field "key" D.string)
            (D.field "ctrlKey" D.bool)
            (D.field "metaKey" D.bool)
            |> D.andThen
                (\pressed ->
                    if pressed then
                        D.succeed ( Execute, True )

                    else
                        D.fail "Normal editing"
                )
        )


editor : Workspace -> Html Msg
editor model =
    H.section [ A.class "editor" ]
        [ H.div [ A.class "row" ]
            [ H.h2 [] [ H.span [] [ H.text "01" ], H.text " Editor" ]
            , H.select [ A.id "program", A.disabled (model.phase == Loading), named "Choose a script to run", Ev.on "change" (D.map Select Ev.targetValue) ]
                (List.map
                    (\script ->
                        H.option [ A.selected (script.title == model.current.title), A.value script.title ]
                            [ H.text script.title ]
                    )
                    model.scripts
                )
            , H.button [ A.id "reset", A.disabled (model.phase == Loading), Ev.onClick Reset ] [ H.text "Reset" ]
            ]
        , H.textarea
            [ A.id "source"
            , named "Edit es code"
            , A.rows 7
            , A.disabled (model.phase == Loading)
            , A.spellcheck False
            , A.attribute "autocapitalize" "off"
            , A.autocomplete False
            , A.placeholder "Type or paste your own es code here"
            , A.value (source model)
            , Ev.onInput Edit
            , shortcut
            ]
            []
        , H.div [ A.class "row", A.id "controls" ]
            [ H.button [ A.id "run", A.disabled (model.phase == Loading), A.hidden (model.phase == Running), Ev.onClick Execute ] [ H.text "▶ Run" ]
            , H.button [ A.id "stop", A.hidden (model.phase /= Running), Ev.onClick Stop ] [ H.text "■ Stop" ]
            , H.button [ A.id "copy", Ev.onClick Copy ] [ H.text model.copy ]
            , H.span [ A.id "keys" ] [ H.text "Ctrl / ⌘ + Enter" ]
            ]
        , Invocation.view Configure Load model.options
        ]


transcript : Phase -> ( String, String )
transcript phase =
    case phase of
        Loading ->
            ( "Loading…", "" )

        Edited ->
            ( "Edited", "Run to see your changes." )

        Running ->
            ( "Running…", "" )

        Completed output ->
            ( "Exit 0 · Local Wasm", output )

        Failed status message ->
            ( "Exit " ++ String.fromInt status, message )

        Stopped ->
            ( "Stopped", "Stopped." )

        Unavailable message ->
            ( "Unavailable", message )


screen : Workspace -> Html Msg
screen model =
    let
        ( status, output ) =
            transcript model.phase

        line : { text : String, cursor : Int }
        line =
            LineEditor.snapshot model.prompt

        position : { row : Int, column : Int }
        position =
            LineEditor.position { columns = model.columns, prefix = String.length EsPrompt.prefix } model.prompt

        frame : E.Value
        frame =
            E.object
                [ ( "output", E.string output )
                , ( "line", E.string line.text )
                , ( "prefix", E.string EsPrompt.prefix )
                , ( "columns", E.int model.columns )
                , ( "row", E.int position.row )
                , ( "column", E.int position.column )
                , ( "busy", E.bool (model.phase == Running || model.phase == Loading) )
                ]
    in
    H.section [ A.class "screen" ]
        [ H.div [ A.class "row" ]
            [ H.h2 [] [ H.span [] [ H.text "02" ], H.text " Terminal" ]
            , H.span [ A.id "state", A.attribute "role" "status", A.attribute "data-request" (String.fromInt model.request) ] [ H.text status ]
            ]
        , H.node "es-terminal" [ A.id "tty", A.property "frame" frame ] []
        , H.pre [ A.id "output", A.class "sr", A.attribute "aria-live" "polite" ] [ H.text output ]
        , H.div [ A.id "hint" ]
            [ H.text "At "
            , H.code [] [ H.text "es >" ]
            , H.text " type "
            , H.code [ A.id "suggest" ]
                [ H.text
                    (if model.current.title == "Playlist" then
                        "echo $#tracks"

                     else
                        "echo hello"
                    )
                ]
            , H.text " and press Enter. Each command reruns the editor first."
            ]
        ]


view : Model -> Html Msg
view state =
    case state of
        Invalid message ->
            H.p [ A.attribute "role" "alert" ] [ H.text message ]

        WorkspaceReady model ->
            H.div [ A.id "playground" ]
                [ case model.phase of
                    Unavailable message ->
                        H.div [ A.id "demo", A.attribute "role" "alert" ]
                            [ H.section [] [ H.p [] [ H.text message ], H.pre [] [ H.text (source model) ] ]
                            , H.section [] [ H.a [ A.href "#install" ] [ H.text "Run es locally" ] ]
                            ]

                    _ ->
                        H.div [ A.id "demo" ] [ editor model, screen model ]
                , H.p [ A.class "try" ]
                    [ H.b [] [ H.text "Try it" ], H.span [ A.id "tip" ] (inline model.current.description) ]
                , H.p [ A.id "scratch" ]
                    [ H.text "Choose "
                    , H.strong [] [ H.text "Blank script" ]
                    , H.text " to run your own es code. Edits stay in this tab until you reset the selected script or reload. Each run gets a fresh virtual folder. Use built-ins here. External commands, pipes and job control need native es."
                    ]
                , H.section [ A.id "examples" ]
                    [ H.h2 [] [ H.text "More examples" ]
                    , H.div [ A.class "steps" ]
                        (model.scripts |> List.filter (\script -> not (String.isEmpty script.output)) |> List.map exampleView)
                    ]
                ]
