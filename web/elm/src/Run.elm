module Run exposing (Event(..), Phase(..), accept, eventDecoder, validate)

import Json.Decode as D exposing (Decoder)


type Phase
    = Loading
    | Edited
    | Running
    | Completed String
    | Failed Int String
    | Stopped
    | Unavailable String


type Event
    = Ready
    | Resized Int
    | Keys String
    | Paste String
    | Finished Int Int String
    | Copied Int Bool
    | FileRead Int Bool String
    | Offline String


eventDecoder : Decoder Event
eventDecoder =
    D.field "type" D.string
        |> D.andThen
            (\tag ->
                case tag of
                    "ready" ->
                        D.succeed Ready

                    "resize" ->
                        D.field "columns" D.int
                            |> D.andThen
                                (\columns ->
                                    if columns > 0 then
                                        D.succeed (Resized columns)

                                    else
                                        D.fail "Invalid terminal width"
                                )

                    "keys" ->
                        D.map Keys (D.field "data" D.string)

                    "paste" ->
                        D.map Paste (D.field "data" D.string)

                    "result" ->
                        D.map3 Finished (D.field "id" D.int) (D.field "status" D.int) (D.field "text" D.string)

                    "file" ->
                        D.map3 FileRead (D.field "id" D.int) (D.field "ok" D.bool) (D.field "text" D.string)

                    "copied" ->
                        D.map2 Copied (D.field "id" D.int) (D.field "ok" D.bool)

                    "offline" ->
                        D.map Offline (D.field "message" D.string)

                    _ ->
                        D.fail "Unknown interpreter event"
            )


accept : Int -> Phase -> Int -> Int -> String -> Phase
accept current phase request status output =
    if current /= request || phase /= Running then
        phase

    else if status == 0 then
        Completed output

    else
        Failed status output


validate : String -> Result String String
validate source =
    if String.length source > 4096 || String.contains "\u{0000}" source || String.foldl countBytes 0 source > 4096 then
        Err "Use at most 4096 UTF-8 bytes with no NUL characters."

    else
        Ok source


countBytes : Char -> Int -> Int
countBytes char total =
    let
        point : Int
        point =
            Char.toCode char
    in
    if point < 128 then
        total + 1

    else if point < 2048 then
        total + 2

    else if point < 65536 then
        total + 3

    else
        total + 4
