/* VaaniConnect built-in Hinglish engine: runs in the browser, no API key needed */
const VE = (() => {
  // ---------- Devanagari -> Roman (rough, good enough for matching) ----------
  const CONS = {
    क: "k",
    ख: "kh",
    ग: "g",
    घ: "gh",
    ङ: "n",
    च: "ch",
    छ: "chh",
    ज: "j",
    झ: "jh",
    ञ: "n",
    ट: "t",
    ठ: "th",
    ड: "d",
    ढ: "dh",
    ण: "n",
    त: "t",
    थ: "th",
    द: "d",
    ध: "dh",
    न: "n",
    प: "p",
    फ: "ph",
    ब: "b",
    भ: "bh",
    म: "m",
    य: "y",
    र: "r",
    ल: "l",
    व: "v",
    श: "sh",
    ष: "sh",
    स: "s",
    ह: "h",
    क़: "q",
    ख़: "kh",
    ग़: "g",
    ज़: "z",
    ड़: "r",
    ढ़: "rh",
    फ़: "f",
    ळ: "l",
  };
  const VOW = {
    अ: "a",
    आ: "aa",
    इ: "i",
    ई: "ii",
    उ: "u",
    ऊ: "uu",
    ए: "e",
    ऐ: "ai",
    ओ: "o",
    औ: "au",
    ऋ: "ri",
    ऑ: "o",
  };
  const MAT = {
    "ा": "aa",
    "ि": "i",
    "ी": "ii",
    "ु": "u",
    "ू": "uu",
    "े": "e",
    "ै": "ai",
    "ो": "o",
    "ौ": "au",
    "ृ": "ri",
    "ॉ": "o",
  };
  const DIG = {
    "०": "0",
    "१": "1",
    "२": "2",
    "३": "3",
    "४": "4",
    "५": "5",
    "६": "6",
    "७": "7",
    "८": "8",
    "९": "9",
  };
  function translit(word) {
    const ch = [...word.normalize("NFC")];
    if (!ch.some((c) => /[ऀ-ॿ]/.test(c))) return word;
    let out = "";
    for (let i = 0; i < ch.length; i++) {
      let c = ch[i];
      if (ch[i + 1] === "़" && CONS[c + "़"]) {
        c += "़";
        i++;
      }
      if (DIG[c]) {
        out += DIG[c];
        continue;
      }
      if (CONS[c]) {
        out += CONS[c];
        const n = ch[i + 1];
        if (n === "्") {
          i++;
          continue;
        } // virama: no vowel
        if (MAT[n]) continue; // vowel sign follows
        if (i + 1 >= ch.length) continue; // inherent vowel dropped at word end
        // medial schwa deletion: vowel + C(a) + C+vowel-sign -> drop the 'a' (raamapur -> raampur)
        const prevVowel = /[aeiou]$/.test(out.slice(0, -CONS[c].length));
        const n2 = ch[i + 2];
        if (prevVowel && out.length > CONS[c].length && CONS[n] && MAT[n2])
          continue;
        out += "a";
        continue;
      }
      if (MAT[c]) out += MAT[c];
      else if (VOW[c]) out += VOW[c];
      else if (c === "ं" || c === "ँ") out += "n";
      else if (c === "ः") out += "h";
      else out += c;
    }
    return out;
  }
  // canonical roman form: lowercase, long vowels and doubled letters collapsed
  function norm(word) {
    if (/^\d+\.\d+$/.test(word)) return word;
    let w = translit(word)
      .toLowerCase()
      .replace(/[^a-z0-9/]/g, "");
    return w
      .replace(/ee/g, "i")
      .replace(/oo/g, "u")
      .replace(/([a-z])\1+/g, "$1");
  }
  const S = (list) => new Set(list.map(norm));
  const K = (list) =>
    list.map((s) =>
      s
        .split(/[\s\-]+/)
        .map(norm)
        .filter(Boolean),
    );

  // ---------- numbers (Hindi, English, digits) ----------
  const NUM_RAW = {
    shunya: 0,
    zero: 0,
    sifar: 0,
    ek: 1,
    one: 1,
    do: 2,
    two: 2,
    teen: 3,
    tin: 3,
    three: 3,
    chaar: 4,
    char: 4,
    four: 4,
    paanch: 5,
    panch: 5,
    five: 5,
    chhe: 6,
    chhah: 6,
    chah: 6,
    six: 6,
    saat: 7,
    seven: 7,
    aath: 8,
    eight: 8,
    nau: 9,
    nine: 9,
    das: 10,
    ten: 10,
    gyarah: 11,
    gyara: 11,
    eleven: 11,
    barah: 12,
    bara: 12,
    twelve: 12,
    terah: 13,
    thirteen: 13,
    chaudah: 14,
    fourteen: 14,
    pandrah: 15,
    fifteen: 15,
    solah: 16,
    sixteen: 16,
    satrah: 17,
    atharah: 18,
    unnis: 19,
    bees: 20,
    twenty: 20,
    ikkis: 21,
    bais: 22,
    teis: 23,
    chaubis: 24,
    pachchis: 25,
    pachis: 25,
    chhabbis: 26,
    sattais: 27,
    atthais: 28,
    untis: 29,
    tees: 30,
    thirty: 30,
    paintis: 35,
    chalis: 40,
    chaalis: 40,
    forty: 40,
    paintalis: 45,
    pachas: 50,
    pachaas: 50,
    fifty: 50,
    saath: 60,
    sixty: 60,
    painsath: 65,
    sattar: 70,
    seventy: 70,
    pachhattar: 75,
    assi: 80,
    eighty: 80,
    pachasi: 85,
    nabbe: 90,
    ninety: 90,
    pachanve: 95,
  };
  const NUM = {};
  for (const [k, v] of Object.entries(NUM_RAW)) NUM[norm(k)] = v;
  const HUNDRED = S(["sau", "hundred"]),
    THOUSAND = S(["hazaar", "hajar", "thousand"]);
  const POINT = S(["point", "dashamlav"]);
  const isDigits = (t) => /^\d+(\.\d+)?$/.test(t);
  function numberAt(T, i) {
    if (i >= T.length) return null;
    let cur = 0,
      total = 0,
      j = i,
      used = false,
      lastHundred = false;
    while (j < T.length) {
      const w = T[j].n;
      if (isDigits(w)) {
        if (!used) {
          cur = parseFloat(w);
          used = true;
          j++;
          lastHundred = false;
          continue;
        }
        if (lastHundred) {
          cur += parseFloat(w);
          j++;
          lastHundred = false;
          continue;
        }
        break;
      }
      if (w in NUM) {
        const n = NUM[w];
        if (!used) cur = n;
        else if (lastHundred)
          cur += n; // ek sau tees = 130
        else if (cur > 0 && cur < 10 && n >= 10 && n < 100)
          cur = cur * 100 + n; // one thirty = 130
        else if (cur >= 20 && cur < 100 && cur % 10 === 0 && n < 10)
          cur += n; // twenty five
        else break;
        used = true;
        lastHundred = false;
        j++;
        continue;
      }
      if (HUNDRED.has(w) && !lastHundred) {
        cur = (cur || 1) * 100;
        used = true;
        lastHundred = true;
        j++;
        continue;
      }
      if (THOUSAND.has(w)) {
        total += (cur || 1) * 1000;
        cur = 0;
        used = true;
        lastHundred = true;
        j++;
        continue;
      }
      break;
    }
    if (used && T[j] && POINT.has(T[j].n) && T[j + 1]) {
      // "nau point paanch" = 9.5
      const d = T[j + 1].n;
      const dv = /^\d$/.test(d) ? +d : d in NUM && NUM[d] < 10 ? NUM[d] : null;
      if (dv != null) {
        cur += dv / 10;
        j += 2;
      }
    }
    return used ? { value: total + cur, end: j } : null;
  }

  // ---------- tokens ----------
  function tokenize(text) {
    const t = String(text)
      .replace(/(\d)\s*\/\s*(\d)/g, "$1 / $2")
      .replace(/(\d)\.(\d)/g, "$1․$2")
      .replace(/[,.;!?।|:]/g, " , ")
      .replace(/․/g, ".");
    return t
      .split(/\s+/)
      .filter(Boolean)
      .map((o) => ({ o, n: o === "," ? "," : norm(o) }))
      .filter((x) => x.n !== "");
  }
  const FILLER = S([
    "ki",
    "ka",
    "ke",
    "ko",
    "hai",
    "he",
    "h",
    "tha",
    "thi",
    "the",
    "di",
    "diye",
    "diya",
    "de",
    "gai",
    "gaya",
    "laga",
    "lagi",
    "lage",
    "hua",
    "hui",
    "aur",
    "or",
    "and",
    "is",
    "was",
    "at",
    "of",
    "to",
    "me",
    "mein",
    "mai",
    "ji",
    "bhi",
    "ab",
    "abhi",
    "kul",
    "wala",
    "wali",
    "vala",
    "vali",
    ",",
  ]);
  const NEG = S(["nahi", "nahin", "nai", "no", "not", "na", "mat", "galat"]);
  function kwAt(T, i, kws) {
    for (const k of kws)
      if (k.length && k.every((p, d) => T[i + d] && T[i + d].n === p))
        return k.length;
    return 0;
  }
  function skip(T, j, extra) {
    while (j < T.length && (FILLER.has(T[j].n) || (extra && extra.has(T[j].n))))
      j++;
    return j;
  }
  // self-correction: "<value> nahi <new value>" keeps the last one
  function corrected(T, j, parse) {
    let k = j;
    if (T[k] && T[k].n === ",") k++;
    if (T[k] && NEG.has(T[k].n)) {
      const v = parse(T, skip(T, k + 1));
      if (v) return corrected(T, v.end, parse) || v;
    }
    return null;
  }
  // number said right after a keyword, else right before it
  function numNear(T, kws, extra) {
    let found = null;
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, kws);
      if (!L) continue;
      let v = numberAt(T, skip(T, i + L, extra));
      if (v) {
        v = corrected(T, v.end, numberAt) || v;
        found = v;
        continue;
      }
      let b = i - 1;
      while (b >= 0 && (FILLER.has(T[b].n) || (extra && extra.has(T[b].n))))
        b--;
      for (let s = Math.max(0, b - 3); s <= b; s++) {
        const q = numberAt(T, s);
        if (q && q.end === b + 1) {
          found = q;
          break;
        }
      }
    }
    return found;
  }

  // ---------- fuzzy option match ----------
  function lev(a, b) {
    const m = a.length,
      n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j),
      pp = prev;
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
          cur[j] = Math.min(cur[j], pp[j - 2] + 1); // swapped letters
      }
      pp = prev;
      prev = cur;
    }
    return prev[n];
  }
  function matchOption(T, from, to, options) {
    let best = null;
    for (const opt of options) {
      const names = K([opt.label, ...(opt.syn || [])]);
      for (let i = from; i < to; i++)
        for (const nm of names) {
          let dist = 0,
            ok = nm.length > 0;
          for (let d = 0; d < nm.length && ok; d++) {
            const t = T[i + d];
            if (!t || i + d >= to) {
              ok = false;
              break;
            }
            const e = lev(t.n, nm[d]);
            if (e > (nm[d].length >= 5 ? 1 : 0)) ok = false;
            else dist += e;
          }
          if (
            ok &&
            (!best ||
              dist < best.dist ||
              (dist === best.dist && nm.length > best.len))
          )
            best = {
              option: opt.label,
              exact: dist === 0,
              dist,
              len: nm.length,
              start: i,
              end: i + nm.length,
            };
        }
    }
    if (best) best.alts = best.exact ? [] : closeOptions(T, best, options);
    return best;
  }
  // Other options nearly as close to the words heard ("Ranpur": Rampur, then Dhanpur), closest first.
  // The follow-up offers them: "Gaon Rampur ya Dhanpur?"
  function closeOptions(T, best, options) {
    const heard = T.slice(best.start, best.end).map((t) => t.n).join(" ");
    const out = [];
    for (const opt of options) {
      if (opt.label === best.option) continue;
      let d = Infinity;
      for (const nm of K([opt.label, ...(opt.syn || [])])) d = Math.min(d, lev(heard, nm.join(" ")));
      if (d <= 2) out.push({ option: opt.label, d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 2).map((o) => o.option);
  }

  // ---------- dates ----------
  const MONTHS = [
    ["january", "janvari", "janavari", "jan"],
    ["february", "farvari", "faravari", "feb"],
    ["march", "marc"],
    ["april", "aprail", "apral"],
    ["may", "mai", "mayi"],
    ["june", "jun"],
    ["july", "julai"],
    ["august", "agast", "agst"],
    ["september", "sitambar", "sitanbar", "sept", "sep"],
    ["october", "aktubar", "aktobar", "oct"],
    ["november", "navambar", "navanbar", "nov"],
    ["december", "disambar", "disanbar", "dishambar", "dec"],
  ].map((a) => a.map(norm));
  const monthIdx = (t) => MONTHS.findIndex((a) => a.includes(t));
  const WEEK = S(["hafte", "hapte", "week", "weeks", "saptah"]),
    DAYS = S(["din", "day", "days"]);
  function dateFrom(T, from, to, today) {
    for (let j = from; j < Math.min(T.length, to); j++) {
      const m = monthIdx(T[j].n);
      if (m >= 0) {
        let day = null;
        for (let s = Math.max(from, j - 3); s < j; s++) {
          const q = numberAt(T, s);
          if (q && q.end === j) {
            day = q.value;
            break;
          }
        }
        const after = numberAt(T, j + 1);
        if (day == null && after && after.value <= 31) day = after.value;
        if (day && day >= 1 && day <= 31) {
          let dt = new Date(today.getFullYear(), m, day);
          if (
            dt <
            new Date(today.getFullYear(), today.getMonth(), today.getDate())
          )
            dt = new Date(today.getFullYear() + 1, m, day);
          return dt;
        }
        return null;
      }
      const w2 = T[j + 1] && T[j + 1].n;
      if ((T[j].n === norm("agle") || T[j].n === "next") && w2 && WEEK.has(w2))
        return new Date(today.getTime() + 7 * 864e5);
      const q = numberAt(T, j);
      if (q && T[q.end] && WEEK.has(T[q.end].n))
        return new Date(today.getTime() + q.value * 7 * 864e5);
      if (q && T[q.end] && DAYS.has(T[q.end].n))
        return new Date(today.getTime() + q.value * 864e5);
    }
    return null;
  }
  const MON = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const fmtDate = (d) =>
    d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : "";
  const isoDate = (d) =>
    d
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
      : "";
  function fromIso(s) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  // ---------- antenatal (ANC) visit form ----------
  const ANC = {
    villages: [
      { label: "Rampur" },
      { label: "Ramnagar" },
      { label: "Belha" },
      { label: "Sirsa" },
      { label: "Dhanpur" },
    ],
    kw: {
      months: K(["mahine", "mahina", "mahinon", "month", "months", "maah"]),
      bp: K(["bp", "bipi", "bi pi", "b p", "blood pressure"]),
      hb: K([
        "hb",
        "echbi",
        "ech bi",
        "h b",
        "hemoglobin",
        "himoglobin",
        "haemoglobin",
      ]),
      ifa: K(["ifa", "i f a", "ayaran", "iron", "ayran"]),
      goli: K(["goli", "goliyan", "goliya", "tablet", "tablets"]),
      td: K([
        "td",
        "tidi",
        "ti di",
        "t d",
        "tt",
        "tika",
        "teeka",
        "injection",
        "sui",
      ]),
      next: K([
        "agla checkup",
        "agli checkup",
        "agla",
        "agli",
        "agle",
        "next visit",
        "next checkup",
        "next",
        "checkup",
        "chekap",
      ]),
    },
    dose: [
      { label: "1st", syn: ["pehla", "pahla", "pahala", "first", "1st"] },
      {
        label: "2nd",
        syn: ["dusra", "doosra", "dusara", "dusri", "second", "2nd"],
      },
      { label: "Booster", syn: ["booster", "bustar"] },
    ],
    signs: [
      {
        id: "bleeding",
        label: "Bleeding",
        syn: ["bleeding", "khoon aa", "khoon beh", "khoon jaana", "rakt srav"],
      },
      {
        id: "headache",
        label: "Severe headache",
        syn: [
          "sar dard",
          "sir dard",
          "sardard",
          "sirdard",
          "headache",
          "sar me dard",
          "sir me dard",
        ],
      },
      {
        id: "swelling",
        label: "Swelling",
        syn: ["sujan", "soojan", "swelling", "pair suje"],
      },
      {
        id: "fever",
        label: "Fever",
        syn: ["bukhar", "bukhaar", "fever", "taap"],
      },
    ],
    noProblem: K([
      "koi dikkat nahi",
      "koi dikkat nahin",
      "koi problem nahi",
      "no problem",
      "no problems",
      "sab theek",
      "sab normal",
      "koi taklif nahi",
      "koi lakshan nahi",
      "koi lakshan nahin",
      "lakshan nahi",
      "koi khatra nahi",
    ]),
  };
  const NAME_SKIP = S([
    "naam",
    "nam",
    "name",
    "mahila",
    "patient",
    "beneficiary",
    "labharthi",
  ]);
  const IFA_EXTRA = new Set([...ANC.kw.ifa, ...ANC.kw.goli].flat());
  const SEP = S(["by", "bay", "ba", "/", "upon", "over", "batta", "bata"]);

  function extractANC(text, today = new Date()) {
    const T = tokenize(text),
      f = {};
    const set = (k, value, status, note = "") =>
      (f[k] = { value, status, note });
    const anyKw = (i) => Object.values(ANC.kw).some((k) => kwAt(T, i, k));
    const vil = matchOption(T, 0, T.length, ANC.villages);
    if (vil)
      set(
        "village",
        vil.option,
        vil.exact ? "ok" : "unsure",
        vil.exact ? "" : `Heard "${T[vil.start].o}" – is it ${vil.option}?`,
      );
    if (vil && vil.alts.length) f.village.alts = vil.alts;
    // name: words at the start, until a village, number or keyword
    const nameToks = [];
    for (let i = 0; i < T.length && nameToks.length < 4; i++) {
      if (vil && i === vil.start) break;
      if (T[i].n === ",") {
        if (nameToks.length) break;
        continue;
      }
      if (numberAt(T, i) || anyKw(i)) break;
      if (
        !nameToks.length &&
        (NAME_SKIP.has(T[i].n) || FILLER.has(T[i].n) || NEG.has(T[i].n))
      )
        continue;
      nameToks.push(T[i].o);
    }
    if (nameToks.length)
      set(
        "name",
        nameToks
          .map((w) =>
            /^[a-z]/i.test(w)
              ? w[0].toUpperCase() + w.slice(1).toLowerCase()
              : w,
          )
          .join(" "),
        nameToks.length >= 2 ? "ok" : "unsure",
        nameToks.length < 2 ? "Only one name heard" : "",
      );
    // months pregnant
    for (let i = 0; i < T.length; i++) {
      if (!kwAt(T, i, ANC.kw.months)) continue;
      let q = null;
      for (let s = Math.max(0, i - 3); s < i; s++) {
        const x = numberAt(T, s);
        if (x && x.end === i) {
          q = x;
          break;
        }
      }
      if (!q) q = numberAt(T, skip(T, i + 1));
      if (q)
        set(
          "months",
          q.value,
          q.value >= 1 && q.value <= 9 ? "ok" : "unsure",
          q.value > 9 || q.value < 1 ? "Should be 1 to 9" : "",
        );
    }
    // BP: "<upper> by <lower>"
    const bpParse = (T2, j) => {
      const a = numberAt(T2, j);
      if (!a) return null;
      let k = a.end;
      if (T2[k] && SEP.has(T2[k].n)) k++;
      const b = numberAt(T2, k);
      return b
        ? { value: [a.value, b.value], end: b.end }
        : { value: [a.value, null], end: a.end };
    };
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, ANC.kw.bp);
      if (!L) continue;
      let v = bpParse(T, skip(T, i + L));
      if (!v) continue;
      v = corrected(T, v.end, bpParse) || v;
      const [s, d] = v.value,
        inRange = s >= 70 && s <= 250 && (d == null || (d >= 40 && d <= 150));
      set(
        "bp",
        d == null ? `${s}/?` : `${s}/${d}`,
        inRange && d != null ? "ok" : "unsure",
        !inRange
          ? `BP ${s}/${d ?? "?"} is unusual – please confirm`
          : d == null
            ? "Lower BP number not heard"
            : "",
      );
      f.bp.sys = s;
      f.bp.dia = d;
    }
    const hb = numNear(T, ANC.kw.hb);
    if (hb)
      set(
        "hb",
        hb.value,
        hb.value >= 3 && hb.value <= 18 ? "ok" : "unsure",
        hb.value < 3 || hb.value > 18 ? "Hb should be 3 to 18" : "",
      );
    const ifa =
      numNear(T, ANC.kw.ifa, IFA_EXTRA) || numNear(T, ANC.kw.goli, IFA_EXTRA);
    if (ifa)
      set(
        "ifa",
        ifa.value,
        ifa.value <= 200 ? "ok" : "unsure",
        ifa.value > 200 ? "Very high count – confirm" : "",
      );
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, ANC.kw.td);
      if (!L) continue;
      const m = matchOption(
        T,
        Math.max(0, i - 2),
        Math.min(T.length, i + L + 3),
        ANC.dose,
      );
      if (m) set("td", m.option, "ok");
    }
    const none = ANC.noProblem.some((k) => T.some((_, i) => kwAt(T, i, [k])));
    const signs = [];
    if (!none)
      for (const s of ANC.signs) {
        const kws = K(s.syn);
        for (let i = 0; i < T.length; i++) {
          const L = kwAt(T, i, kws);
          if (!L) continue;
          const next = T.slice(i + L, i + L + 3).map((t) => t.n);
          const stop = next.findIndex((w) => w === norm("aur") || w === ",");
          if ((stop < 0 ? next : next.slice(0, stop)).some((w) => NEG.has(w)))
            continue;
          if (!signs.includes(s.id)) signs.push(s.id);
        }
      }
    if (none || signs.length)
      set("signs", signs, "ok", none ? "No problems reported" : "");
    for (let i = 0; i < T.length; i++) {
      const L = kwAt(T, i, ANC.kw.next);
      if (!L) continue;
      const d = dateFrom(T, i, i + L + 6, today);
      if (d) {
        set("next", isoDate(d), "ok");
        f.next.label = fmtDate(d);
      }
    }
    return f;
  }
  function riskANC(v) {
    const r = [];
    if (v.bp && v.bp.sys && (v.bp.sys >= 140 || (v.bp.dia && v.bp.dia >= 90)))
      r.push("High BP");
    if (v.hb && +v.hb.value < 7) r.push("Severe anaemia (Hb below 7)");
    if (v.signs && v.signs.value.length) r.push("Danger sign reported");
    return r;
  }

  // ---------- any form: find each label, take the words after it ----------
  function extractGeneric(text, fields, today = new Date()) {
    const T = tokenize(text),
      hits = [];
    fields.forEach((fd, idx) => {
      for (const nm of K([fd.label, ...(fd.syn || [])].filter(Boolean)))
        for (let i = 0; i < T.length; i++) {
          let ok = nm.length > 0;
          for (let d = 0; d < nm.length && ok; d++) {
            const t = T[i + d];
            if (!t || lev(t.n, nm[d]) > (nm[d].length >= 5 ? 1 : 0)) ok = false;
          }
          if (ok) hits.push({ idx, start: i, end: i + nm.length });
        }
    });
    hits.sort(
      (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
    );
    const clean = [];
    let lastEnd = -1;
    for (const h of hits)
      if (h.start >= lastEnd) {
        clean.push(h);
        lastEnd = h.end;
      }
    const out = {};
    clean.forEach((h, k) => {
      const nxt = clean[k + 1];
      let s = skip(T, h.end),
        e = nxt ? nxt.start : T.length;
      while (e > s && FILLER.has(T[e - 1].n)) e--;
      const seg = T.slice(s, e).filter((t) => t.n !== ",");
      if (seg.length) out[h.idx] = coerce(fields[h.idx], seg, today);
    });
    return out;
  }
  function coerce(fd, seg, today) {
    const raw = seg.map((t) => t.o).join(" ");
    if (fd.type === "number") {
      for (let i = 0; i < seg.length; i++) {
        const q = numberAt(seg, i);
        if (q) return { value: q.value, status: "ok" };
      }
      return { value: raw, status: "unsure", note: "Expected a number" };
    }
    if (fd.type === "phone") {
      let digits = "";
      seg.forEach((t) => {
        if (/^\d+$/.test(t.n)) digits += t.n;
        else if (t.n in NUM && NUM[t.n] < 10) digits += NUM[t.n];
      });
      return {
        value: digits,
        status: digits.length === 10 ? "ok" : "unsure",
        note:
          digits.length === 10
            ? ""
            : `Heard ${digits.length} digits, expected 10`,
      };
    }
    if (fd.type === "date") {
      const d = dateFrom(seg, 0, seg.length, today);
      return d
        ? { value: isoDate(d), label: fmtDate(d), status: "ok" }
        : { value: "", status: "unsure", note: `Date "${raw}" not understood` };
    }
    if (fd.type === "dropdown") {
      const m = matchOption(
        seg,
        0,
        seg.length,
        (fd.options || []).map((o) => ({ label: o })),
      );
      return m
        ? {
          value: m.option,
          status: m.exact ? "ok" : "unsure",
          note: m.exact ? "" : `Closest option to "${raw}"`,
          ...(m.alts.length ? { alts: m.alts } : {}),
        }
        : {
          value: "",
          status: "unsure",
          note: `"${raw}" is not one of the options`,
        };
    }
    return {
      value: raw.replace(/(^|\s)([a-z])/g, (_, a, c) => a + c.toUpperCase()),
      status: "ok",
    };
  }
  const YES = S([
    "haan",
    "han",
    "ha",
    "haanji",
    "hanji",
    "haji",
    "yes",
    "ok",
    "okay",
    "sahi",
    "theek",
    "thik",
    "bilkul",
    "correct",
  ]);
  function isYes(text) {
    const n = tokenize(text)
      .map((t) => t.n)
      .filter((w) => w !== ",");
    return (
      n.length > 0 &&
      n.length <= 4 &&
      YES.has(n[0]) &&
      !n.some((w) => NEG.has(w))
    );
  }
  return {
    tokenize,
    norm,
    numberAt,
    lev,
    extractANC,
    riskANC,
    extractGeneric,
    isYes,
    fmtDate,
    fromIso,
    ANC,
  };
})();
if (typeof module !== "undefined") module.exports = VE;
