module EsPrompt exposing (empty, feed, prefix)

import LineEditor exposing (Editor)


prefix : String
prefix =
    "es > "


empty : Editor
empty =
    LineEditor.init { limit = 256, historyLimit = 32 }


{-| Keep the prompt's Ctrl+A and Ctrl+E bindings with LineEditor v1.
Clipboard text goes directly to LineEditor.paste.
-}
feed : String -> Editor -> ( Editor, List String )
feed chunk =
    chunk
        |> String.replace "\u{0001}" "\u{001B}[H"
        |> String.replace "\u{0005}" "\u{001B}[F"
        |> LineEditor.feed
