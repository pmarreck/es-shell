{ pkgs, es, self }:
let
  interpreter = import ./interpreter.nix { inherit pkgs es; };
  editorRev = "e847b1792e4ebeab56bbdd3c4432c43632c28b23";
  editorUrl = "https://raw.githubusercontent.com/pmarreck/xattr_stream/${editorRev}/web/shared/ghostty/v1";
  elmInputs = {
    inherit pkgs;
    lineEditor = pkgs.fetchurl {
      url = "${editorUrl}/LineEditor.elm";
      hash = "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
    };
  };
  editorLicense = pkgs.fetchurl {
    url = "${editorUrl}/LICENSE";
    hash = "sha256-Iz258IS7MCPDDBtGWsLOo6GMHKr2vEVcyrMWx/IxYnY=";
  };
  frontend = import ./elm/default.nix elmInputs;
  elm = import ./elm/checks.nix elmInputs;
  ghostty = pkgs.fetchurl {
    url = "https://registry.npmjs.org/ghostty-web/-/ghostty-web-0.4.0.tgz";
    hash = "sha256-kL9HO2x/Q6teUu6Y2CleBPscawe5KOl5VInfHoy4gC4=";
  };
  revision = if self ? rev && self ? revCount
    then "r${toString self.revCount}-${builtins.substring 0 6 self.rev}"
    else "local preview";
  site = pkgs.runCommand "es-pages" {
    nativeBuildInputs = [ pkgs.nodejs pkgs.resvg ];
    inherit revision;
    commit = self.rev or "";
  } ''
    mkdir "$out"
    ln -s ${./.} web
    ln -s ${../README.md} README.md
    ln -s ${../COPYING} COPYING
    tar xzf ${ghostty} package/LICENSE package/dist/ghostty-web.umd.cjs
    node web/check-example.mjs ${es}/bin/es
    node web/generate.mjs ${interpreter} "$out" ${frontend} ${editorLicense}
    resvg -w 32 web/record.svg "$out/icon.png"
    resvg -w 180 web/record.svg "$out/touch.png"
    resvg --use-fonts-dir ${pkgs.dejavu_fonts}/share/fonts card.svg "$out/card.png"
    ln "$out/README.html" "$out/index.html"
  '';
  browser = pkgs.runCommand "es-pages-test" {
    nativeBuildInputs = [ pkgs.chromium pkgs.nodejs ];
    FONTCONFIG_FILE = pkgs.makeFontsConf { fontDirectories = [ pkgs.dejavu_fonts ]; };
  } ''
    export HOME="$TMPDIR" IN_NIX_SANDBOX=1
    cd ${site}
    timeout 180 node ${./browser.mjs}
    touch "$out"
  '';
in { inherit site browser elm; }
