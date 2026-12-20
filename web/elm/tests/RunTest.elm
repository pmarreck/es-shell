module RunTest exposing (tests)

import EsPrompt
import Expect
import Json.Decode as D
import Run exposing (Event(..), Phase(..))
import Test exposing (Test, describe, test)


tests : Test
tests =
    describe "Interpreter protocol"
        [ test "an escape split across chunks moves the insertion point before submission" <|
            \_ ->
                let
                    ( draft, _ ) =
                        EsPrompt.empty |> EsPrompt.feed "echo 82 2\u{001B}["

                    ( edited, _ ) =
                        EsPrompt.feed "D8" draft

                    ( _, lines ) =
                        EsPrompt.feed "\u{000D}" edited
                in
                ( EsPrompt.snapshot edited, lines )
                    |> Expect.equal ( { text = "echo 82 82", cursor = 9 }, [ "echo 82 82" ] )
        , test "history restores the original draft and insertion point" <|
            \_ ->
                let
                    ( recalled, _ ) =
                        EsPrompt.feed "echo first\u{000D}echo abc\u{001B}[D\u{001B}[A" EsPrompt.empty

                    ( restored, _ ) =
                        EsPrompt.feed "\u{001B}[B" recalled
                in
                ( EsPrompt.snapshot recalled, EsPrompt.snapshot restored )
                    |> Expect.equal ( { text = "echo first", cursor = 10 }, { text = "echo abc", cursor = 7 } )
        , test "paste cannot submit a second line or exceed the prompt budget" <|
            \_ ->
                EsPrompt.paste ("abc\n" ++ String.repeat 300 "x") EsPrompt.empty
                    |> EsPrompt.snapshot
                    |> Expect.equal { text = "abc" ++ String.repeat 253 "x", cursor = 256 }
        , test "count UTF-8 bytes, including astral characters" <|
            \_ ->
                let
                    limit : String
                    limit =
                        String.repeat 1024 "🎧"
                in
                [ limit, limit ++ "x", "é" ++ String.repeat 4095 "a", "echo\u{0000}ignored" ]
                    |> List.map (Run.validate >> Result.toMaybe)
                    |> Expect.equal [ Just limit, Nothing, Nothing, Nothing ]
        , test "decode a real result" <|
            \_ ->
                D.decodeString Run.eventDecoder """{"type":"result","id":5,"status":1,"text":"bad command"}"""
                    |> Expect.equal (Ok (Finished 5 1 "bad command"))
        , test "reject missing, malformed, null and unexpected events" <|
            \_ ->
                [ """{"type":"result","id":5,"text":"x"}"""
                , """{"type":"result","id":5,"status":"0","text":"x"}"""
                , """{"type":"keys","data":null}"""
                , """{"type":"unknown"}"""
                ]
                    |> List.filterMap (D.decodeString Run.eventDecoder >> Result.toMaybe)
                    |> Expect.equal []
        , test "late results cannot overwrite edits, cancellation, a new run or its result" <|
            \_ ->
                [ Run.accept 5 Running 4 0 "late"
                , Run.accept 5 Stopped 5 0 "late"
                , Run.accept 5 Edited 5 0 "late"
                , Run.accept 5 (Completed "first") 5 1 "duplicate"
                , Run.accept 5 Running 5 2 "error"
                , Run.accept 6 Running 6 0 "recovered"
                ]
                    |> Expect.equal [ Running, Stopped, Edited, Completed "first", Failed 2 "error", Completed "recovered" ]
        ]
