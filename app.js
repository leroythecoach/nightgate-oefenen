(function () {
  var $ = function (id) { return document.getElementById(id); };
  var NIVEAUS = [
    { id: "makkelijk", naam: "Makkelijk", uitleg: "Vriendelijk, staat open, één klein bezwaar." },
    { id: "gemiddeld", naam: "Gemiddeld", uitleg: "Twee bezwaren, soms kortaf." },
    { id: "lastig", naam: "Lastig", uitleg: "Kortaf en wantrouwend, meerdere bezwaren." }
  ];
  var st = { naam: "", code: "", niveau: "", scenario: "", berichten: [], bezig: false, einde: false, reden: "" };

  function bewaar() {
    try { localStorage.setItem("ng_sessie", JSON.stringify({ naam: st.naam, code: st.code, niveau: st.niveau, scenario: st.scenario, berichten: st.berichten, einde: st.einde, reden: st.reden })); } catch (e) {}
  }
  function wis() { try { localStorage.removeItem("ng_sessie"); } catch (e) {} }

  function show(id) {
    ["v-login", "v-home", "v-chat", "v-uitslag"].forEach(function (v) { $(v).classList.toggle("hidden", v !== id); });
    window.scrollTo(0, 0);
  }
  function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }

  function api(body) {
    body.naam = st.naam; body.code = st.code;
    var c = new AbortController();
    var klok = setTimeout(function () { c.abort(); }, body.actie === "afronden" ? 180000 : 60000);
    return fetch(window.NG_API, { method: "POST", signal: c.signal, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d.ok) throw new Error(d.fout || "Er ging iets mis."); return d; },
        function (e) { throw new Error(e && e.name === "AbortError" ? "Het duurde te lang." : "Geen verbinding."); })
      .finally(function () { clearTimeout(klok); });
  }
  // Een beurt zonder tekst is mislukt: stil opnieuw proberen.
  function beurt(poging) {
    return api({ actie: "beurt", niveau: st.niveau, scenario: st.scenario, berichten: st.berichten }).then(function (d) {
      if (d.tekst) return d;
      if (d.einde) { d.tekst = "(Het gesprek is afgelopen.)"; return d; }
      if (poging < 3) return beurt(poging + 1);
      throw new Error("Er kwam geen antwoord.");
    });
  }

  // ---------- inloggen
  $("login-btn").onclick = function () {
    st.naam = $("naam").value.trim(); st.code = $("code").value.trim();
    $("login-err").textContent = "";
    if (st.naam.length < 2) { $("login-err").textContent = "Vul je voornaam in."; return; }
    if (!st.code) { $("login-err").textContent = "Vul de toegangscode in."; return; }
    $("login-btn").disabled = true;
    api({ actie: "status" }).then(function (d) {
      try { localStorage.setItem("ng_naam", st.naam); } catch (e) {}
      toonHome(d.status);
    }).catch(function (e) { $("login-err").textContent = e.message; })
      .then(function () { $("login-btn").disabled = false; });
  };
  try { $("naam").value = localStorage.getItem("ng_naam") || ""; } catch (e) {}
  $("code").addEventListener("keydown", function (e) { if (e.key === "Enter") $("login-btn").click(); });

  // ---------- kiezen
  function toonHome(status) {
    $("hallo").textContent = "Hoi " + st.naam;
    var alles = true, html = "";
    NIVEAUS.forEach(function (n) {
      var s = status[n.id] || { gedaan: 0, beste: 0 };
      if (!s.gedaan) alles = false;
      html += '<div class="card lvl"><h3>' + n.naam + '</h3><div class="mut">' + n.uitleg + '</div>' +
        '<div><span class="badge ' + (s.gedaan ? "done" : "") + '">' + (s.gedaan ? "Gedaan (" + s.gedaan + "x)" : "Nog niet gedaan") + '</span></div>' +
        '<button class="primary" data-n="' + n.id + '">' + (s.gedaan ? "Opnieuw" : "Start") + '</button></div>';
    });
    $("niveaus").innerHTML = html;
    $("klaar").classList.toggle("hidden", !alles);
    $("home-err").textContent = "";
    Array.prototype.forEach.call($("niveaus").querySelectorAll("button"), function (b) {
      b.onclick = function () { startGesprek(b.getAttribute("data-n"), b); };
    });
    show("v-home");
  }

  // ---------- gesprek
  function omlaag() { window.scrollTo(0, document.documentElement.scrollHeight); }
  function voegToe(rol, tekst) {
    var d = document.createElement("div");
    d.className = "msg " + (rol === "user" ? "s" : "k");
    d.textContent = tekst;
    $("chat").appendChild(d);
    omlaag();
    return d;
  }
  function spreek(tekst) {
    if (!$("voorlezen").checked || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(tekst);
    u.lang = "nl-NL";
    var v = window.speechSynthesis.getVoices().filter(function (x) { return /^nl/i.test(x.lang); })[0];
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  }

  function startGesprek(niveau, knop) {
    knop.disabled = true; $("home-err").textContent = "";
    st.niveau = niveau; st.berichten = []; st.einde = false; st.reden = ""; st.scenario = "";
    api({ actie: "start", niveau: niveau }).then(function (d) {
      st.scenario = d.scenario;
      st.berichten.push({ role: "assistant", content: d.tekst });
      bewaar();
      $("chat").innerHTML = "";
      $("chat-titel").textContent = "Gesprek: " + NIVEAUS.filter(function (n) { return n.id === niveau; })[0].naam;
      $("chat-sub").textContent = "";
      $("chat-err").textContent = "";
      $("invoer").value = ""; $("stuur").disabled = false; $("ophang").disabled = false; $("invoer").disabled = false;
      show("v-chat");
      voegToe("assistant", d.tekst); spreek(d.tekst);
      $("invoer").focus();
    }).catch(function (e) { $("home-err").textContent = e.message; })
      .then(function () { knop.disabled = false; });
  }

  function verstuur() {
    if (st.bezig || st.einde) return;
    var t = $("invoer").value.trim();
    if (!t) return;
    stopMic();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    $("invoer").value = ""; $("chat-err").textContent = "";
    st.berichten.push({ role: "user", content: t });
    voegToe("user", t);
    bewaar();
    st.bezig = true; $("stuur").disabled = true;
    var wacht = voegToe("assistant", "…"); wacht.classList.add("typing");
    beurt(1).then(function (d) {
      st.berichten.push({ role: "assistant", content: d.tekst });
      bewaar();
      wacht.classList.remove("typing"); wacht.textContent = d.tekst; omlaag(); spreek(d.tekst);
      if (d.einde) { st.einde = true; st.reden = d.reden || "gesprek afgerond"; bewaar(); setTimeout(afronden, 1500); }
    }).catch(function (e) {
      wacht.remove();
      st.berichten.pop(); bewaar();
      $("invoer").value = t;
      $("chat-err").textContent = e.message + " Probeer het opnieuw.";
    }).then(function () { st.bezig = false; if (!st.einde) $("stuur").disabled = false; });
  }
  $("stuur").onclick = verstuur;
  $("invoer").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); verstuur(); } });
  $("ophang").onclick = function () {
    if (st.berichten.filter(function (b) { return b.role === "user"; }).length === 0) {
      if (!confirm("Je hebt nog niets gezegd. Toch ophangen? Dit gesprek wordt dan niet opgeslagen.")) return;
      wis(); show("v-home"); api({ actie: "status" }).then(function (d) { toonHome(d.status); }); return;
    }
    if (confirm("Ophangen en je gesprek laten beoordelen?")) { st.reden = st.einde ? st.reden : "setter hing op"; afronden(); }
  };

  function afronden() {
    if (st.afrondend) return;
    st.afrondend = true; stopMic();
    $("stuur").disabled = true; $("ophang").disabled = true; $("invoer").disabled = true;
    var w = voegToe("assistant", "Je gesprek wordt beoordeeld. Dit duurt even…"); w.classList.add("typing");
    api({ actie: "afronden", niveau: st.niveau, scenario: st.scenario, berichten: st.berichten, reden: st.reden || "gesprek afgerond" })
      .then(function (d) { st.status = d.status; wis(); toonUitslag(d.beoordeling); })
      .catch(function (e) {
        w.remove(); $("chat-err").innerHTML = esc(e.message) + ' <button id="opnieuw">Opnieuw proberen</button>';
        $("opnieuw").onclick = function () { $("chat-err").textContent = ""; st.afrondend = false; afronden(); };
      }).then(function () { st.afrondend = false; });
  }

  function kleur(n) { return n >= 8 ? "hi" : n >= 6 ? "mid" : "lo"; }
  var LABELS = { opening: "Opening", boodschap: "Boodschap", toon: "Toon", bezwaren: "Bezwaren", afsluiting: "Afsluiting", regelnaleving: "Regelnaleving" };
  function toonUitslag(o) {
    var h = '<h3 style="margin-top:0">' + esc(o.resultaat) + '</h3><p><b>' + esc(o.eindoordeel) + '</b> · gemiddeld <span class="' + kleur(o.gemiddelde) + '"><b>' + o.gemiddelde + '</b></span></p>';
    Object.keys(LABELS).forEach(function (k) { h += '<div class="score"><span>' + LABELS[k] + '</span><b class="' + kleur(o.scores[k]) + '">' + o.scores[k] + '</b></div>'; });
    h += "<p>" + esc(o.totaalindruk) + "</p>";
    h += "<h4>Wat ging goed</h4>";
    (o.sterke_punten || []).forEach(function (p) { h += "<p>" + esc(p.punt) + '<br><span class="quote">"' + esc(p.citaat) + '"</span></p>'; });
    h += "<h4>Wat kan beter</h4>";
    (o.verbeterpunten || []).forEach(function (p) { h += "<p>" + esc(p.punt) + '<br><span class="quote">"' + esc(p.citaat) + '"</span><br>Beter: ' + esc(p.beter) + "</p>"; });
    if ((o.rode_vlaggen || []).length) { h += '<h4 class="lo">Let op</h4>'; o.rode_vlaggen.forEach(function (r) { h += "<p>" + esc(r) + "</p>"; }); }
    var st2 = st.status || {}, alles = NIVEAUS.every(function (n) { return st2[n.id] && st2[n.id].gedaan; });
    h += '<p class="mut">' + (alles ? "Je hebt nu alle drie de niveaus gedaan." : "Nog te doen: " + NIVEAUS.filter(function (n) { return !(st2[n.id] && st2[n.id].gedaan); }).map(function (n) { return n.naam.toLowerCase(); }).join(", ") + ".") + "</p>";
    $("uitslag").innerHTML = h;
    show("v-uitslag");
  }
  $("terug").onclick = function () { toonHome(st.status || {}); };

  // ---------- hervatten na verversen of herladen
  (function hervat() {
    var o; try { o = JSON.parse(localStorage.getItem("ng_sessie") || "null"); } catch (e) { o = null; }
    if (!o || !o.berichten || !o.berichten.length || !o.scenario) return;
    st.naam = o.naam; st.code = o.code; st.niveau = o.niveau; st.scenario = o.scenario;
    st.berichten = o.berichten.filter(function (b) { return b.content && String(b.content).trim(); });
    if (!st.berichten.length) { wis(); return; }
    st.einde = !!o.einde; st.reden = o.reden || "";
    bewaar();
    $("chat").innerHTML = "";
    st.berichten.forEach(function (b) { voegToe(b.role, b.content); });
    var n = NIVEAUS.filter(function (x) { return x.id === st.niveau; })[0];
    $("chat-titel").textContent = "Gesprek: " + (n ? n.naam : st.niveau);
    $("chat-sub").textContent = "Je gesprek is hersteld.";
    show("v-chat");
    if (st.einde) { afronden(); }
    else if (st.berichten[st.berichten.length - 1].role === "user") { $("chat-err").textContent = "De verbinding viel weg tijdens je laatste bericht. Stuur het opnieuw."; $("invoer").value = st.berichten.pop().content; bewaar(); $("chat").lastChild.remove(); }
  })();

  // ---------- inspreken
  var rec = null, recAan = false;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("mic").style.display = "none"; }
  function stopMic() { if (rec && recAan) { try { rec.stop(); } catch (e) {} } recAan = false; $("mic").classList.remove("on"); }
  $("mic").onclick = function () {
    if (recAan) { stopMic(); return; }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    rec = new SR(); rec.lang = "nl-NL"; rec.interimResults = true; rec.continuous = true;
    var basis = $("invoer").value ? $("invoer").value + " " : "";
    rec.onresult = function (ev) {
      var t = ""; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      $("invoer").value = basis + t;
    };
    rec.onend = function () { recAan = false; $("mic").classList.remove("on"); };
    rec.onerror = function () { recAan = false; $("mic").classList.remove("on"); };
    rec.start(); recAan = true; $("mic").classList.add("on");
  };
})();
