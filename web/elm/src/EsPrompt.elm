module EsPrompt exposing (Editor, empty, feed, paste, snapshot)

{-| The one-line es prompt accepts 256 printable ASCII cells. The multiline
script editor handles Unicode and scripts up to 4 KiB.
-}


type alias Draft =
    { text : String, cursor : Int }


type Editor
    = Editor Draft (List Draft) (Maybe ( Int, Draft )) String


blank : Draft
blank =
    Draft "" 0


empty : Editor
empty =
    Editor blank [] Nothing ""


snapshot : Editor -> { text : String, cursor : Int }
snapshot (Editor draft _ _ _) =
    draft


paste : String -> Editor -> Editor
paste data (Editor draft history browsing _) =
    let
        inserted : String
        inserted =
            data |> String.filter (\c -> c >= ' ' && c <= '~') |> String.left (256 - String.length draft.text)
    in
    Editor
        (Draft
            (String.left draft.cursor draft.text ++ inserted ++ String.dropLeft draft.cursor draft.text)
            (draft.cursor + String.length inserted)
        )
        history
        browsing
        ""


feed : String -> Editor -> ( Editor, List String )
feed data editor =
    case String.uncons data of
        Nothing ->
            ( editor, [] )

        Just ( char, rest ) ->
            if char == '\u{000D}' || char == '\n' then
                let
                    (Editor draft history _ _) =
                        editor

                    saved : List Draft
                    saved =
                        if draft.text == "" then
                            history

                        else
                            List.take 32 (Draft draft.text (String.length draft.text) :: history)

                    ( next, lines ) =
                        feed rest (Editor blank saved Nothing "")
                in
                ( next, draft.text :: lines )

            else
                feed rest (key char editor)


key : Char -> Editor -> Editor
key char ((Editor draft history browsing pending) as editor) =
    let
        sequence : String
        sequence =
            pending ++ String.fromChar char

        move : Int -> Editor
        move offset =
            Editor { draft | cursor = clamp 0 (String.length draft.text) offset } history browsing ""

        recall : Int -> Editor
        recall delta =
            let
                ( index, saved ) =
                    Maybe.withDefault ( -1, draft ) browsing

                target : Int
                target =
                    index + delta
            in
            if target < 0 then
                Editor saved history Nothing ""

            else
                case List.head (List.drop target history) of
                    Nothing ->
                        move draft.cursor

                    Just line ->
                        Editor line history (Just ( target, saved )) ""

        remove : Int -> Editor
        remove offset =
            if offset < 0 || offset >= String.length draft.text then
                move draft.cursor

            else
                Editor (Draft (String.left offset draft.text ++ String.dropLeft (offset + 1) draft.text) offset) history browsing ""
    in
    case sequence of
        "\u{001B}[D" ->
            move (draft.cursor - 1)

        "\u{001B}[C" ->
            move (draft.cursor + 1)

        "\u{001B}[A" ->
            recall 1

        "\u{001B}[B" ->
            recall -1

        "\u{001B}[3~" ->
            remove draft.cursor

        _ ->
            if List.member sequence [ "\u{001B}[H", "\u{001B}OH", "\u{001B}[1~", "\u{0001}" ] then
                move 0

            else if List.member sequence [ "\u{001B}[F", "\u{001B}OF", "\u{001B}[4~", "\u{0005}" ] then
                move (String.length draft.text)

            else if char == '\u{007F}' || char == '\u{0008}' then
                remove (draft.cursor - 1)

            else if char == '\u{001B}' then
                Editor draft history browsing "\u{001B}"

            else if pending == "" then
                paste sequence editor

            else if sequence == "\u{001B}[" || sequence == "\u{001B}O" || (String.length pending < 16 && (Char.isDigit char || char == ';')) then
                Editor draft history browsing sequence

            else
                move draft.cursor
