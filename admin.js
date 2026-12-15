(function () {
  var $ = function (id) { return document.getElementById(id); };
  var NIVEAUS = ["makkelijk", "gemiddeld", "lastig"];
  var LABELS = { opening: "Opening", boodschap: "Boodschap", toon: "Toon", bezwaren: "Bezwaren", afsluiting: "Afsluiting", regelnaleving: "Regelnaleving" };
  var ww = "", rijen = [], filter = "";
  function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
  function kleur(n) { return n >= 8 ? "hi" : n >= 6 ? "mid" : "lo"; }
  function api(body) {
    body.wachtwoord = ww;
    return fetch(window.NG_API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d.ok) throw new Error(d.fout || "Fout"); return d; });
  }
  function laad() {
    return api({ actie: "admin_lijst" }).then(function (d) {
      rijen = d.rijen.slice().reverse();
      teken();
    });
  }
  $("a-btn").onclick = function () {
    ww = $("ww").value; $("a-err").textContent = "";
    laad().then(function () { $("a-login").classList.add("hidden"); $("a-main").classList.remove("hidden"); })
      .catch(function (e) { $("a-err").textContent = e.message; });
  };
  $("ww").addEventListener("keydown", function (e) { if (e.key === "Enter") $("a-btn").click(); });
  $("ververs").onclick = function () { laad(); };

  function teken() {
    // setters
    var per = {};
    rijen.forEach(function (r) {
      var k = String(r.naam).trim().toLowerCase();
      var s = per[k] || (per[k] = { naam: r.naam, n: {}, laatste: "" });
      var l = s.n[r.niveau] || (s.n[r.niveau] = { aantal: 0, beste: 0 });
      l.aantal++; l.beste = Math.max(l.beste, Number(r.gemiddelde) || 0);
      if (!s.laatste || r.tijd > s.laatste) s.laatste = r.tijd;
    });
    var namen = Object.keys(per).sort();
    var h = "<table><tr><th>Setter</th>" + NIVEAUS.map(function (n) { return "<th>" + n + "</th>"; }).join("") + "<th>Alle drie</th><th>Laatste</th></tr>";
    namen.forEach(function (k) {
      var s = per[k], alle = NIVEAUS.every(function (n) { return s.n[n]; });
      h += '<tr class="click" data-k="' + esc(k) + '"><td><b>' + esc(s.naam) + "</b></td>";
      NIVEAUS.forEach(function (n) {
        var l = s.n[n];
        h += "<td>" + (l ? '<span class="badge done">' + l.aantal + "x · beste " + l.beste + "</span>" : '<span class="badge">nog niet</span>') + "</td>";
      });
      h += "<td>" + (alle ? '<span class="hi">Ja</span>' : '<span class="mut">Nee</span>') + "</td><td>" + esc(s.laatste) + "</td></tr>";
    });
    h += "</table>";
    $("setters").innerHTML = namen.length ? h : '<p class="mut">Nog geen gesprekken.</p>';
    Array.prototype.forEach.call($("setters").querySelectorAll("tr.click"), function (tr) {
      tr.onclick = function () { filter = filter === tr.getAttribute("data-k") ? "" : tr.getAttribute("data-k"); teken(); };
    });

    // lijst
    var lijst = rijen.filter(function (r) { return !filter || String(r.naam).trim().toLowerCase() === filter; });
    $("lijst-titel").textContent = filter ? "Gesprekken van " + (lijst[0] ? lijst[0].naam : filter) + " (klik de setter nogmaals om alles te zien)" : "Alle gesprekken";
    var t = "<table><tr><th>Tijd</th><th>Setter</th><th>Niveau</th><th>Scenario</th><th>Resultaat</th><th>Gem.</th><th>Eindoordeel</th><th>Jij</th></tr>";
    lijst.forEach(function (r) {
      var vlag = r.rode_vlaggen && r.rode_vlaggen.length ? ' <span class="lo" title="rode vlag">⚑</span>' : "";
      t += '<tr class="click" data-id="' + esc(r.id) + '"><td>' + esc(r.tijd) + "</td><td>" + esc(r.naam) + "</td><td>" + esc(r.niveau) + "</td><td>" + esc(r.scenario) + "</td><td>" + esc(r.resultaat) + vlag + '</td><td class="' + kleur(r.gemiddelde) + '"><b>' + esc(r.gemiddelde) + "</b></td><td>" + esc(r.eindoordeel) + "</td><td>" + esc(r.admin_oordeel) + "</td></tr>";
    });
    t += "</table>";
    $("lijst").innerHTML = lijst.length ? t : '<p class="mut">Geen gesprekken.</p>';
    Array.prototype.forEach.call($("lijst").querySelectorAll("tr.click"), function (tr) {
      tr.onclick = function () { detail(tr.getAttribute("data-id")); };
    });
  }

  function detail(id) {
    var r = rijen.filter(function (x) { return String(x.id) === id; })[0];
    if (!r) return;
    $("detail").classList.remove("hidden");
    $("d-titel").textContent = r.naam + " · " + r.niveau + " · " + r.scenario;
    var h = "<p><b>" + esc(r.resultaat) + "</b> · " + esc(r.eindoordeel) + " · gemiddeld <b class=\"" + kleur(r.gemiddelde) + "\">" + esc(r.gemiddelde) + "</b> · " + esc(r.beurten) + " beurten · einde: " + esc(r.reden_einde) + "</p>";
    Object.keys(LABELS).forEach(function (k) { h += '<div class="score"><span>' + LABELS[k] + '</span><b class="' + kleur(r[k]) + '">' + esc(r[k]) + "</b></div>"; });
    h += "<p>" + esc(r.totaalindruk) + "</p>";
    if (r.rode_vlaggen && r.rode_vlaggen.length) { h += '<h4 class="lo">Rode vlaggen</h4>'; r.rode_vlaggen.forEach(function (v) { h += "<p>" + esc(v) + "</p>"; }); }
    h += "<h4>Sterke punten</h4>";
    (r.sterke_punten || []).forEach(function (p) { h += "<p>" + esc(p.punt) + '<br><span class="quote">"' + esc(p.citaat) + '"</span></p>'; });
    h += "<h4>Verbeterpunten</h4>";
    (r.verbeterpunten || []).forEach(function (p) { h += "<p>" + esc(p.punt) + '<br><span class="quote">"' + esc(p.citaat) + '"</span><br>Beter: ' + esc(p.beter) + "</p>"; });
    h += "<h4>Het gesprek</h4><pre class=\"tr\">" + esc(r.transcript) + "</pre>";
    h += '<h4>Jouw oordeel</h4><div class="row"><select id="oordeel" style="max-width:260px">' +
      ["", "Goedgekeurd", "Opnieuw oefenen", "Gesprek nodig"].map(function (o) { return '<option' + (o === r.admin_oordeel ? " selected" : "") + ">" + o + "</option>"; }).join("") +
      '</select></div><label for="notitie">Notitie</label><textarea id="notitie" rows="3">' + esc(r.admin_notitie) + '</textarea><div class="row" style="margin-top:10px"><button class="primary" id="bewaar">Opslaan</button><span class="mut" id="bewaard"></span></div>';
    $("d-body").innerHTML = h;
    $("bewaar").onclick = function () {
      $("bewaar").disabled = true;
      api({ actie: "admin_beoordeling", id: id, oordeel: $("oordeel").value, notitie: $("notitie").value }).then(function () {
        r.admin_oordeel = $("oordeel").value; r.admin_notitie = $("notitie").value;
        $("bewaard").textContent = "Opgeslagen"; teken();
      }).catch(function (e) { $("bewaard").textContent = e.message; })
        .then(function () { $("bewaar").disabled = false; });
    };
    $("detail").scrollIntoView({ behavior: "smooth" });
  }
})();
