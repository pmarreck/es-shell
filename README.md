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

[Edit and run this example in your browser](https://pmarreck.github.io/es-shell/README.html) with a fresh virtual filesystem on each run.

Try removing the quotes around `Blue Hour`. You’ll get four calls instead of three. Run `echo $#tracks` to count the words.

## Run it on Linux

With Nix flakes enabled, run these commands from the checkout and paste the example at the es prompt.

```sh
./build
./result/bin/es
```

Run `./test` for the full suite. See [CI and platform support](docs/CI.md), the original [installation notes](INSTALL), and [eight more examples](WHY_ES.md).

## Explore es

- Read the [manual](doc/es.1), browse [scripts](examples/), or see how es defines its own commands in [initial.es](initial.es).
- Read Haahr and Rakitzis’s [paper on higher-order functions](doc/usenix-w93.ps) with its [errata](doc/ERRATA). See also the [change history](CHANGES) and [archived mailing list](doc/es-list.gz).
- The [upstream repository](https://github.com/wryun/es-shell) and [project site](https://wryun.github.io/es-shell/) preserve the original project. The historical FTP address was `ftp://ftp.sys.utoronto.ca/pub/es`. The [sample startup file](examples/esrc.haahr) and [esdebug](esdebug) are experimental.

## Credits

Paul Haahr and Byron Rakitzis created es, drawing on Plan 9’s rc, Scheme and Tcl. This implementation grew out of Rakitzis’s public domain rc. Soren Dayton maintained 0.9beta1 and James Haggerty maintained later versions.

[Es is in the public domain](COPYING). Please credit the authors when distributing it. The browser demo includes separately licensed components with notices on the page.

[![Mechatron Prime CI](https://img.shields.io/endpoint?url=https%3A%2F%2Fthelio-nixos.tail66c90.ts.net%2Fbadges%2Fes-shell.json&style=for-the-badge)](https://thelio-nixos.tail66c90.ts.net/mechatron-prime/)
