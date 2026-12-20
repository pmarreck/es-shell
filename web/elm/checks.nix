# The README verification loop, offline in the Nix sandbox: elm-format,
# elm-test-rs and elm-review. default.nix is the production build; a project
# flake exposes both as checks so `nix flake check` runs everything.
{ pkgs, lineEditor }:
let
  inherit (pkgs) elmPackages;
  elm = elmPackages.elm;
in
pkgs.stdenvNoCC.mkDerivation {
  name = "es-readme-checks";
  src = pkgs.lib.fileset.toSource {
    root = ./.;
    fileset = pkgs.lib.fileset.unions [ ./elm.json ./src ./tests ./review/elm.json ./review/src ];
  };
  nativeBuildInputs = [ elm elmPackages.elm-format elmPackages.elm-test-rs elmPackages.elm-review pkgs.nodejs ];
  buildPhase = import ./nix/elm-home.nix {
    inherit pkgs elm;
    projects = [
      { elmJson = ./elm.json; sources = import ./elm-srcs.nix; }
      { elmJson = ./review/elm.json; sources = import ./review/elm-srcs.nix; }
    ];
    # elm-test-rs compiles its runner from this package; see the file.
    extraSources = [ (import ./nix/test-runner-srcs.nix) ];
  } + ''
    export HOME="$TMPDIR"
    export GHCRTS=-N2
    cp ${lineEditor} src/LineEditor.elm
    elm-format --validate src tests review/src
    elm-test-rs --workers 1 --offline --compiler "$(command -v elm)"
    # This pin's review CLI bundles a parser manifest for elm/json 1.1.3.
    # Build that parser with the same patch release as both offline projects.
    cli="$TMPDIR/review-cli"
    cp -R --no-preserve=mode ${elmPackages.elm-review}/lib/node_modules/elm-review "$cli"
    substituteInPlace "$cli/parseElm/elm.json" \
      --replace-fail '"elm/json": "1.1.3"' '"elm/json": "${(import ./elm-srcs.nix)."elm/json".version}"'
    node "$cli/bin/elm-review" --offline --compiler "$(command -v elm)"
  '';
  installPhase = "touch $out";
}
