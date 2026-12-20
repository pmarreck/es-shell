# es

Keep filenames and song titles intact as you pass them between shell functions. In es, a list can hold quoted words and a function can take another function as an argument. Here, `each` calls the function starting with `@` once per track.

```es
tracks = ('Blue Hour' Daybreak 'Night Drive')
fn each f songs {
    for (song = $songs) $f $song
}
each @ title { echo Play $title } $tracks
```

```text
Play Blue Hour
Play Daybreak
Play Night Drive
```

[Run es in your browser](https://pmarreck.github.io/es-shell/README.html). Pick an example or choose **Blank script**, paste your own es code and press **Run**. The browser runs the real interpreter with a fresh virtual filesystem. Use built-ins here and native es for external commands, pipes and job control.

Try removing the quotes around `Blue Hour`. You’ll get four calls instead of three. Run `echo $#tracks` to count the words.

At the browser’s `es >` prompt, type `echo $tracks(3 1)` with the original playlist selected. Press Enter to replay the script and print `Night Drive Blue Hour` after it. Each prompt command starts fresh, so put definitions you want to reuse in the editor.

Try editing a command in place. Type `echo 82 2`, press Left, type `8`, then press Enter. You should see `82 82`. Up and Down walk through recent commands and return you to your draft. The prompt accepts 256 printable ASCII characters. Use the editor for multiline or Unicode scripts.

Open **Script file, arguments and input** to load a local UTF-8 script up to 4 KiB. You can inspect it before you press **Run**. For a quick test, enter `echo $1 $2 <={%read}` in a blank script, put `two words` and `-x` on separate argument lines, then enter `Daybreak` as standard input. The result is `two words -x Daybreak`. The trace checkbox enables the shell’s `-x` flag separately.

## More examples

### Number the tracks

One `for` loop walks two lists in step. The `^` operator joins the parts of each label into a single word.

```es
tracks = (Dawn 'Blue Hour' Dusk)
for (n = 01 02 03; t = $tracks) {
    echo $n^' - '^$t
}
```

```text
01 - Dawn
02 - Blue Hour
03 - Dusk
```

### Preview new filenames

`~~` extracts what matched the star. `<={…}` collects the results as a list. The JPG drops out and the space survives.

```es
files = ('A B.wav' art.jpg C.wav)
stems = <={~~ $files *.wav}
for (s = $stems) echo $s^.flac
```

```text
A B.flac
C.flac
```

### Make a closure

`label` returns a function that remembers its own `prefix`. Calling `label` again leaves the first function intact.

```es
fn label prefix {
    result @ title {
        echo $prefix^': '^$title
    }
}
live = <={label Live}
demo = <={label Demo}
$live 'Blue Hour'
$demo Daybreak
```

```text
Live: Blue Hour
Demo: Daybreak
```

## Run it on Linux

With Nix flakes enabled, run these commands from the checkout and paste the example at the es prompt.

```sh
./build
./result/bin/es
```

Run `./test` for the full suite. See [CI and platform support](docs/CI.md), the original [installation notes](INSTALL), and [eight more examples](WHY_ES.md).

## At the native prompt

Type what follows `;` and press Enter. The semicolon doubles as a command separator, so you can paste a command with its prompt still attached. Native es keeps your variables between commands.

```console
; tracks = (Dawn 'Blue Hour' Dusk)
; echo $#tracks
3
; echo $tracks(3 1)
Dusk Dawn
; prompt = 'mix> ' '... '
mix> for (t = $tracks) {
...     echo $t
... }
Dawn
Blue Hour
Dusk
mix> exit
```

The two words in `prompt` set the main prompt and the continuation prompt. After the assignment, es prints `mix>` before a command and `...` while it waits for the closing brace. Leave those markers out when typing. Use `exit` to return to your previous shell.

## History

The Plan 9 connection is Tom Duff’s `rc`, the shell he wrote at Bell Labs. In the fall of 1990, Byron Rakitzis reimplemented `rc` for Unix. He and Paul Haahr built es, short for “extensible shell,” on that public domain Unix implementation. Their [early README](https://github.com/wryun/es-shell/blob/67f9407d63d76690c05ceaf8c7c37fad1d3881fa/README) asks what a “son of rc” might look like.

[Version 0.67](https://github.com/wryun/es-shell/blob/67f9407d63d76690c05ceaf8c7c37fad1d3881fa/version.c) dates to September 30, 1992. In their [Winter 1993 USENIX paper](https://wryun.github.io/es-shell/paper.html), Haahr and Rakitzis described how they combined familiar shell syntax with ideas from Scheme, ML and Tcl. Even a pipeline becomes a function call in es, so a script can redefine what a pipe does.

Soren Dayton maintained 0.9beta1. James Haggerty later [collected patches and revived the project](https://wryun.github.io/es-shell/) for modern Unix systems. This fork builds on [upstream es 0.10.0](https://github.com/wryun/es-shell/commit/66ad18eb63aab7bab9d98676615d4418e31940ad) and adds Nix builds, benchmarks and the WebAssembly playground.

## Explore es

- Read the [manual](doc/es.1), browse [scripts](examples/), or see how es defines its own commands in [initial.es](initial.es).
- Read Haahr and Rakitzis’s [paper on higher-order functions](doc/usenix-w93.ps) with its [errata](doc/ERRATA). See also the [change history](CHANGES) and [archived mailing list](doc/es-list.gz).
- The [upstream repository](https://github.com/wryun/es-shell) and [project site](https://wryun.github.io/es-shell/) preserve the original project. The historical FTP address was `ftp://ftp.sys.utoronto.ca/pub/es`. The [sample startup file](examples/esrc.haahr) and [esdebug](esdebug) are experimental.

## Credits

[Es is in the public domain](COPYING). Please credit Paul Haahr and Byron Rakitzis when distributing it. The browser demo includes separately licensed components with notices on the page.

[![Mechatron Prime CI](https://img.shields.io/endpoint?url=https%3A%2F%2Fthelio-nixos.tail66c90.ts.net%2Fbadges%2Fes-shell.json&style=for-the-badge)](https://thelio-nixos.tail66c90.ts.net/mechatron-prime/)
