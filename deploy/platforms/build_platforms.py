#!/usr/bin/env python3
"""Build CrazyGames and GameDistribution versions of game 4-6 from the Poki versions.

Usage (from the repo root):  python3 deploy/platforms/build_platforms.py

What it changes in each game's index.html (the game code itself stays the same):
  * The Poki SDK wrapper is swapped for a wrapper around the CrazyGames SDK v3 or the
    GameDistribution SDK. It keeps the same interface (start/stop/commercial/rewarded/loaded),
    so every call in the game keeps working.
  * CrazyGames: the game starts only after SDK.init(), and saves go through the CrazyGames
    Data module (cloud save for logged-in players, localStorage for guests).
  * Poki netlib (Poki's multiplayer servers) is removed. The 1v1 cup then plays against a bot
    (marked "Bot"), and the party button is hidden, because a party needs those servers.
  * The test ad text no longer says "Poki".
  * All text is English (dictionary in i18n/<slug>.en.json, see i18n.py).
The GameDistribution game id comes from ids.json next to this file (placeholder until known).
"""
import json, os, re, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import i18n

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.dirname(os.path.abspath(__file__))
GAMES = [("game 4", "glowkeeper"), ("game 5", "sky-cafe"), ("game 6", "pogo-post")]

FAKE_AD = "const adv = document.getElementById('adv');\n  const fakeAd = () => new Promise(r => { adv.style.display = 'flex'; setTimeout(() => { adv.style.display = 'none'; r(true); }, 1400); });"

CG_WRAPPER = """/* ---------- CrazyGames SDK v3 wrapper (same interface as the Poki wrapper; works without SDK) ---------- */
// window.__CG is the initialised SDK (set by the boot script at the end), or null on other domains / with an ad blocker.
const Store = {
  getItem(k) { const d = window.__CG && window.__CG.data; return d ? d.getItem(k) : localStorage.getItem(k); },
  setItem(k, v) { const d = window.__CG && window.__CG.data; if (d) d.setItem(k, v); else localStorage.setItem(k, v); }
};
const Poki = (() => {
  const sdk = window.__CG || null;
  %(fake)s
  let playing = false, loadedSent = false, adBusy = false;
  const call = f => { try { f(); } catch (e) {} };
  const ad = (type, onStart) => new Promise(res => {
    let done = false; const fin = ok => { if (done) return; done = true; adBusy = false; res(ok); };
    try { sdk.ad.requestAd(type, { adStarted: () => { onStart && onStart(); }, adFinished: () => fin(true), adError: () => fin(false) }); } catch (e) { fin(false); }
  });
  return {
    ready: Promise.resolve(),
    loaded() { if (loadedSent) return; loadedSent = true; sdk && call(() => sdk.game.loadingStop()); },
    get sdk() { return !!sdk; },
    get playing() { return playing; },
    start() { if (playing) return; playing = true; sdk && call(() => sdk.game.gameplayStart()); },
    stop() { if (!playing) return; playing = false; sdk && call(() => sdk.game.gameplayStop()); },
    // midgame ad only between runs; the caller mutes in onStart and restores the sound afterwards
    commercial(onStart) { this.stop(); if (!sdk || adBusy) return Promise.resolve(); adBusy = true; return ad('midgame', onStart).then(() => {}); },
    // rewarded ad only when the player taps a reward button; reward only when the ad finished
    rewarded(size, onStart) {
      this.stop(); if (adBusy) return Promise.resolve(false); adBusy = true;
      if (!sdk) { onStart && onStart(); return fakeAd().then(ok => { adBusy = false; return ok; }); }
      return ad('rewarded', onStart);
    }
  };
})();""" % {"fake": FAKE_AD}

CG_HEAD = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n'

CG_BOOT = """<script>
/* boot: start the game after CrazyGames SDK.init() (needed for the Data module); start anyway after 4 s or without SDK */
(function () {
  let started = false;
  const go = sdk => { if (started) return; started = true; window.__CG = sdk; window.__game(); };
  const S = window.CrazyGames && window.CrazyGames.SDK;
  if (!S) return go(null);
  const t = setTimeout(() => go(null), 4000);
  S.init().then(() => {
    clearTimeout(t);
    const ok = S.environment === 'crazygames' || S.environment === 'local';
    if (ok) try { S.game.loadingStart(); } catch (e) {}
    go(ok ? S : null);
  }).catch(() => { clearTimeout(t); go(null); });
})();
</script>
"""

GD_HEAD = """<script>
/* GameDistribution SDK: loaded once at start, events are queued until the game wrapper is ready */
window.GD_OPTIONS = {
  gameId: '%(gid)s',
  onEvent: function (e) { if (window.__gdEvent) window.__gdEvent(e); else (window.__gdQueue = window.__gdQueue || []).push(e); }
};
(function (d, s, id) {
  var js, fjs = d.getElementsByTagName(s)[0];
  if (d.getElementById(id)) return;
  js = d.createElement(s); js.id = id; js.src = 'https://html5.api.gamedistribution.com/main.min.js';
  fjs.parentNode.insertBefore(js, fjs);
}(document, 'script', 'gamedistribution-jssdk'));
</script>
"""

GD_WRAPPER = """/* ---------- GameDistribution SDK wrapper (same interface as the Poki wrapper; works without SDK) ---------- */
const Store = { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
const Poki = (() => {
  %(fake)s
  let playing = false, adBusy = false, cur = null, rewardedOk = false;
  const gd = () => (typeof gdsdk !== 'undefined' && gdsdk && typeof gdsdk.showAd === 'function') ? gdsdk : null;
  const preload = () => { const g = gd(); if (g && typeof g.preloadAd === 'function') try { Promise.resolve(g.preloadAd('rewarded')).catch(() => {}); } catch (e) {} };
  window.__gdEvent = e => {
    switch (e && e.name) {
      case 'SDK_READY': preload(); break;
      case 'SDK_GAME_PAUSE': if (cur) { cur.started = true; cur.onStart && cur.onStart(); } break; // ad is about to play: mute
      case 'SDK_GAME_START': if (cur) cur.fin(); break; // ad is over
      case 'SDK_REWARDED_WATCH_COMPLETE': rewardedOk = true; break;
    }
  };
  (window.__gdQueue || []).splice(0).forEach(window.__gdEvent);
  // resolves true when the ad process ended normally, false on error
  const show = (type, onStart) => new Promise(res => {
    const g = gd(); if (!g) return res(false);
    let done = false;
    const fin = (ok = true) => { if (done) return; done = true; setTimeout(() => { cur = null; res(ok); }, 150); };
    cur = { onStart, fin, started: false };
    setTimeout(() => { if (cur && !cur.started) fin(false); }, 20000); // the ad never started: continue the game
    try { Promise.resolve(g.showAd(type)).then(() => fin(true), () => fin(false)); } catch (e) { fin(false); }
  });
  return {
    ready: Promise.resolve(),
    loaded() {},
    get sdk() { return !!gd(); },
    get playing() { return playing; },
    start() { playing = true; },
    stop() { playing = false; },
    // interstitial only between runs (pre-roll on the first Play, mid-roll before every next run)
    commercial(onStart) { this.stop(); if (!gd() || adBusy) return Promise.resolve(); adBusy = true; return show('interstitial', onStart).then(() => { adBusy = false; }); },
    // rewarded only on a reward button; reward only after SDK_REWARDED_WATCH_COMPLETE
    rewarded(size, onStart) {
      this.stop(); if (adBusy) return Promise.resolve(false); adBusy = true;
      if (!gd()) { onStart && onStart(); return fakeAd().then(ok => { adBusy = false; return ok; }); }
      rewardedOk = false;
      return show('rewarded', onStart).then(ok => { adBusy = false; const got = ok && rewardedOk; rewardedOk = false; preload(); return got; });
    }
  };
})();""" % {"fake": FAKE_AD}

HIDE_PARTY = "<style>#partyBtn{display:none!important}.modes #cupBtn{grid-column:1/-1}</style>\n"


def replace_wrapper(src, wrapper):
    start = src.index("/* ---------- Poki SDK wrapper")
    end = src.index("\n})();", start) + len("\n})();")
    return src[:start] + wrapper + src[end:]


def common(src):
    src = src.replace("Hier läuft auf Poki eine Werbung.<br>(Test-Modus ohne Poki SDK)", "Hier läuft eine Werbung.<br>(Test-Modus ohne Werbe-SDK)")
    # remove Poki netlib (Poki's multiplayer servers); the game falls back to bot / same-browser mode
    m = re.search(r"<script>\s*/\* Poki netlib.*?</script>\n?", src, re.S)
    if m:
        src = src[:m.start()] + "<script>/* multiplayer servers are Poki-only: removed in this version (cup plays against a bot) */</script>\n" + src[m.end():]
        src = src.replace("</head>", HIDE_PARTY + "</head>", 1)
    # no Poki servers: no fake 20 s "searching" wait before the bot joins
    src = src.replace("CUP_SEARCH = 20", "CUP_SEARCH = 3")
    src = re.sub(r"\blocalStorage\.(getItem|setItem)\(", r"Store.\1(", src)
    return src


def build_cg(src):
    src = replace_wrapper(src, CG_WRAPPER)
    src = src.replace("</head>", CG_HEAD + "</head>", 1)
    # wrap the main game script so it runs after SDK.init()
    w = src.index("/* ---------- CrazyGames SDK v3 wrapper")
    s = src.rindex("<script>", 0, w)
    e = src.index("</script>", w)
    src = src[:s] + "<script>\nwindow.__game = function () {\n" + src[s + len("<script>"):e] + "\n};\n</script>\n" + CG_BOOT + src[e + len("</script>"):]
    return src


def build_gd(src, gid):
    src = replace_wrapper(src, GD_WRAPPER)
    src = src.replace("</head>", (GD_HEAD % {"gid": gid}) + "</head>", 1)
    return src


def zip_one(path, html):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        info = zipfile.ZipInfo("index.html", date_time=(2026, 12, 10, 12, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, html)


def main():
    ids = json.load(open(os.path.join(HERE, "ids.json"), encoding="utf8"))
    for folder, slug in GAMES:
        src = open(os.path.join(ROOT, folder, "index.html"), encoding="utf8").read()
        # English text first (CrazyGames requires English; GameDistribution's audience is international)
        src = i18n.apply(common(src), i18n.load_dict(slug))
        for plat, html in (("crazygames", build_cg(src)), ("gamedistribution", build_gd(src, ids["gamedistribution"][slug]))):
            out = os.path.join(ROOT, "deploy", plat)
            os.makedirs(os.path.join(out, slug), exist_ok=True)
            open(os.path.join(out, slug, "index.html"), "w", encoding="utf8").write(html)
            zip_one(os.path.join(out, slug + ".zip"), html)
            print(plat, slug, len(html), "bytes")


if __name__ == "__main__":
    main()
