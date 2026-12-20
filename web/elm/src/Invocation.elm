module Invocation exposing (Options, defaults, encode, view)

import Html as H exposing (Html)
import Html.Attributes as A
import Html.Events as Ev
import Json.Decode
import Json.Encode as E
import Run


type alias Options =
    { arguments : String, stdin : String, trace : Bool }


defaults : Options
defaults =
    Options "" "" False


encode : Options -> Result String E.Value
encode options =
    let
        args : List String
        args =
            if String.isEmpty options.arguments then
                []

            else
                String.lines options.arguments
    in
    if List.length args > 64 then
        Err "Use at most 64 script arguments."

    else
        Run.validate (options.arguments ++ options.stdin)
            |> Result.mapError (always "Use at most 4096 UTF-8 bytes of arguments and input with no NUL characters.")
            |> Result.map
                (\_ ->
                    E.object
                        [ ( "args", E.list E.string args )
                        , ( "stdin", E.string options.stdin )
                        , ( "trace", E.bool options.trace )
                        ]
                )


view : (Options -> msg) -> msg -> Options -> Html msg
view change load options =
    H.details [ A.id "options" ]
        [ H.summary [] [ H.text "Script file, arguments and input" ]
        , H.label []
            [ H.text "Open an es script in the editor (4 KiB maximum)"
            , H.input [ A.id "file", A.type_ "file", Ev.on "change" (Json.Decode.succeed load) ] []
            ]
        , H.label []
            [ H.text "Arguments for $* (one per line)"
            , H.textarea [ A.id "args", A.value options.arguments, A.rows 2, Ev.onInput (\value -> change { options | arguments = value }) ] []
            ]
        , H.label []
            [ H.text "Standard input"
            , H.textarea [ A.id "stdin", A.value options.stdin, A.rows 2, Ev.onInput (\value -> change { options | stdin = value }) ] []
            ]
        , H.label []
            [ H.input [ A.id "trace", A.type_ "checkbox", A.checked options.trace, Ev.onCheck (\value -> change { options | trace = value }) ] []
            , H.text "Trace commands (-x)"
            ]
        ]
