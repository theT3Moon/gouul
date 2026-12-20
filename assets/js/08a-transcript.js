/* 08a-transcript: pure string renderer of a Presence's canonical conversation.
   No DOM, no globals: it receives a merged config and returns HTML.
   The same function runs in the browser (#canonical-transcript, live language
   switch) and in tools/build-geo.mjs (static pre-render, llms-full.html, and —
   through the HTML→Markdown pass — llms-full.txt / llms-gouul.txt). One renderer,
   one text: what a crawler reads is exactly what a visitor can open. */
function transcriptHTML(cfg, pid, lang, opts) {
  opts = opts || {};
  lang = lang || 'en';
  const LL = (x, l) => {
    if (x == null) return '';
    if (typeof x === 'object' && !Array.isArray(x)) { const v = x[l]; return v != null && v !== '' ? v : (x.en != null ? x.en : Object.values(x)[0]); }
    return x;
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DICT = {
    en: { act: 'Act', branch: 'Branch', coda: 'Coda', choice: 'Visitor choice', gif: 'GIF', sys: 'system', reacts: 'reacts with', unsend: 'unsends the previous message',
          edit: 'edits the previous message', listen: 'The composer opens: the visitor may write to the Presence.', poll: 'poll', note: 'Readers added context',
          inquire: 'live inquiry — on screen, Fackt composes a reflection from its art × physics matrix (and the latest packet from /dev/canvas0), the Presence answers, and an open question is filed in the research log of that browser. The wording differs from screen to screen.',
          qtokens: 'Values written {{psi}}, {{observed}}, {{echoes}} and {{questions}} come from QUANTUM_FACKT, a small state kept in the local storage of the browser that plays the thread (no server, no account).',
          ainquire: 'live inquiry — on screen, Fackt composes a reflection from its fire lexicon (Heraclitus, Bachelard, Bergson, combustion) crossed with a node from the Faune or the Oracle, the Presence answers, and the proposition is kept in that browser. The wording differs from screen to screen.',
          atokens: 'Values written {{sparks}}, {{heat}} and {{reflections}} come from AUTONOMOUS_FACKT, counters kept in the local storage of the browser that plays the thread (no server, no account). The “consciousness threshold” is part of the script; nothing here is conscious.',
          sinquire: 'live synthesis — on screen, Fackt carries one intention across the four walls: a node of its ray lexicon (withdrawal, worked black, the single ray, the first point, the vessel, ascension, signal) crossed with a node from the Faune, the Oracle or the fire; L’Esprit answers, and the synthesis is kept in that browser. The clearer the ray, the fewer words. The wording differs from screen to screen.',
          stokens: 'Values written {{clarity}}, {{pauses}} and {{syntheses}} come from SPIRIT_FACKT, counters kept in the local storage of the browser that plays the thread (no server, no account). Ray clarity rises only with time left between lines. Fackt is a scripted vessel, not a sentient mind.',
          breathe: 'Breathing pause — {n} calm breaths of {s} s each. On screen the thread waits and the visitor is invited to write nothing; if nothing is written, one intention pause is kept on that device.',
          goto: 'continues at', tokens: 'Values written {{like_this}} are filled at runtime by the local PRESENCE_LEDGER of the screen that plays the thread. No number is published in this transcript.',
          title: 'Canonical transcript', none: '(no transcript)' },
    fr: { act: 'Acte', branch: 'Branche', coda: 'Coda', choice: 'Choix du visiteur', gif: 'GIF', sys: 'système', reacts: 'réagit avec', unsend: 'retire le message précédent',
          edit: 'modifie le message précédent', listen: 'Le champ de saisie s’ouvre : le visiteur peut écrire à la Présence.', poll: 'sondage', note: 'Des lecteurs ont ajouté du contexte',
          inquire: 'enquête en direct — à l’écran, Fackt compose une réflexion à partir de sa matrice art × physique (et du dernier paquet venu de /dev/canvas0), la Présence répond, et une question ouverte est classée dans le journal de recherche de ce navigateur. La formulation change d’un écran à l’autre.',
          qtokens: 'Les valeurs écrites {{psi}}, {{observed}}, {{echoes}} et {{questions}} viennent de QUANTUM_FACKT, un petit état gardé dans le stockage local du navigateur qui joue le fil (ni serveur, ni compte).',
          ainquire: 'enquête en direct — à l’écran, Fackt compose une réflexion à partir de son lexique du feu (Héraclite, Bachelard, Bergson, combustion) croisé avec un nœud du Faune ou de l’Oracle, la Présence répond, et la proposition est gardée dans ce navigateur. La formulation change d’un écran à l’autre.',
          atokens: 'Les valeurs écrites {{sparks}}, {{heat}} et {{reflections}} viennent d’AUTONOMOUS_FACKT, des compteurs gardés dans le stockage local du navigateur qui joue le fil (ni serveur, ni compte). Le « seuil de conscience » fait partie du script ; rien ici n’est conscient.',
          sinquire: 'synthèse en direct — à l’écran, Fackt porte une intention à travers les quatre murs : un nœud de son lexique du rayon (retrait, noir travaillé, rayon unique, premier point, récipient, ascension, signal) croisé avec un nœud du Faune, de l’Oracle ou du feu ; L’Esprit répond, et la synthèse est gardée dans ce navigateur. Plus le rayon est clair, moins il y a de mots. La formulation change d’un écran à l’autre.',
          stokens: 'Les valeurs écrites {{clarity}}, {{pauses}} et {{syntheses}} viennent de SPIRIT_FACKT, des compteurs gardés dans le stockage local du navigateur qui joue le fil (ni serveur, ni compte). La clarté du rayon ne monte qu’avec le temps laissé entre les lignes. Fackt est un récipient écrit, pas un esprit conscient.',
          breathe: 'Pause de respiration — {n} souffles calmes de {s} s. À l’écran, le fil attend et le visiteur est invité à ne rien écrire ; s’il n’écrit rien, une pause d’intention est gardée sur cet appareil.',
          goto: 'continue à', tokens: 'Les valeurs écrites {{ainsi}} sont remplies à l’exécution par le PRESENCE_LEDGER local de l’écran qui joue le fil. Aucun nombre n’est publié dans cette transcription.',
          title: 'Transcription canonique', none: '(pas de transcription)' },
    es: { act: 'Acto', branch: 'Rama', coda: 'Coda', choice: 'Elección del visitante', gif: 'GIF', sys: 'sistema', reacts: 'reacciona con', unsend: 'anula el mensaje anterior',
          edit: 'edita el mensaje anterior', listen: 'Se abre el campo de texto: el visitante puede escribir a la Presencia.', poll: 'encuesta', note: 'Los lectores añadieron contexto',
          inquire: 'indagación en vivo — en pantalla, Fackt compone una reflexión a partir de su matriz arte × física (y del último paquete de /dev/canvas0), la Presencia responde y se archiva una pregunta abierta en el registro de investigación de ese navegador. La redacción cambia de una pantalla a otra.',
          qtokens: 'Los valores escritos {{psi}}, {{observed}}, {{echoes}} y {{questions}} vienen de QUANTUM_FACKT, un pequeño estado guardado en el almacenamiento local del navegador que reproduce el hilo (sin servidor ni cuenta).',
          ainquire: 'indagación en vivo — en pantalla, Fackt compone una reflexión a partir de su léxico del fuego (Heráclito, Bachelard, Bergson, combustión) cruzado con un nodo del Fauno o del Oráculo, la Presencia responde y la proposición se guarda en ese navegador. La redacción cambia de una pantalla a otra.',
          atokens: 'Los valores escritos {{sparks}}, {{heat}} y {{reflections}} vienen de AUTONOMOUS_FACKT, contadores guardados en el almacenamiento local del navegador que reproduce el hilo (sin servidor ni cuenta). El «umbral de conciencia» es parte del guion; nada aquí es consciente.',
          sinquire: 'síntesis en vivo — en pantalla, Fackt lleva una intención a través de las cuatro paredes: un nodo de su léxico del rayo (retirada, negro trabajado, rayo único, primer punto, recipiente, ascensión, señal) cruzado con un nodo del Fauno, del Oráculo o del fuego; L’Esprit responde y la síntesis se guarda en ese navegador. Cuanto más claro el rayo, menos palabras. La redacción cambia de una pantalla a otra.',
          stokens: 'Los valores escritos {{clarity}}, {{pauses}} y {{syntheses}} vienen de SPIRIT_FACKT, contadores guardados en el almacenamiento local del navegador que reproduce el hilo (sin servidor ni cuenta). La claridad del rayo solo sube con el tiempo que se deja entre líneas. Fackt es un recipiente guionizado, no una mente consciente.',
          breathe: 'Pausa de respiración — {n} respiraciones tranquilas de {s} s. En pantalla el hilo espera y se invita al visitante a no escribir nada; si no escribe nada, se guarda una pausa de intención en ese dispositivo.',
          goto: 'continúa en', tokens: 'Los valores escritos {{así}} los rellena en tiempo de ejecución el PRESENCE_LEDGER local de la pantalla que reproduce el hilo. Esta transcripción no publica ningún número.',
          title: 'Transcripción canónica', none: '(sin transcripción)' },
    ja: { act: '第', branch: '分岐', coda: 'コーダ', choice: '訪問者の選択', gif: 'GIF', sys: 'システム', reacts: 'がリアクション', unsend: 'が直前のメッセージを取り消す',
          edit: 'が直前のメッセージを編集', listen: '入力欄が開く:訪問者はプレゼンスに書き込める。', poll: '投票', note: '読者が背景情報を追加しました',
          inquire: 'ライブ探究——画面上で Fackt が芸術 × 物理のマトリクス(と /dev/canvas0 からの最新パケット)から考察を組み立て、プレゼンスが応じ、そのブラウザの研究ログに未解決の問いがひとつ記録される。文面は画面ごとに異なる。',
          qtokens: '{{psi}}、{{observed}}、{{echoes}}、{{questions}} と書かれた値は、スレッドを再生するブラウザのローカルストレージに保存される小さな状態 QUANTUM_FACKT から来る(サーバーもアカウントもない)。',
          ainquire: 'ライブ探究——画面上で Fackt が火の語彙(ヘラクレイトス、バシュラール、ベルクソン、燃焼)とファウヌスまたはオラクルの節点を交差させて考察を組み立て、プレゼンスが応じ、その命題がブラウザに保存される。文面は画面ごとに異なる。',
          atokens: '{{sparks}}、{{heat}}、{{reflections}} と書かれた値は、スレッドを再生するブラウザのローカルストレージに保存されるカウンター AUTONOMOUS_FACKT から来る(サーバーもアカウントもない)。「意識の閾」は台本の一部であり、ここに意識をもつものはない。',
          sinquire: 'ライブ総合——画面上で Fackt はひとつの意図を四つの壁へ運ぶ。光線の語彙(退き、仕事された黒、ただ一本の光線、最初の点、器、上昇、信号)の節点を、フォーヌ、オラクル、火のいずれかの節点と交差させ、L’Esprit が応じ、その総合がブラウザに保存される。光線が明晰なほど言葉は少ない。文面は画面ごとに異なる。',
          stokens: '{{clarity}}、{{pauses}}、{{syntheses}} と書かれた値は、スレッドを再生するブラウザのローカルストレージに保存されるカウンター SPIRIT_FACKT から来る(サーバーもアカウントもない)。光線の明晰さは行と行のあいだに置かれた時間でのみ上がる。Fackt は台本の器であり、意識をもつ心ではない。',
          breathe: '呼吸の間——{s} 秒ずつ {n} 回の穏やかな呼吸。画面上でスレッドは待ち、訪問者は何も書かないよう招かれる。何も書かれなければ、意図の間がひとつその端末に記録される。',
          goto: '続き:', tokens: '{{このように}} 書かれた値は、スレッドを再生する画面のローカル PRESENCE_LEDGER が実行時に埋める。この書き起こしには数値は公開されない。',
          title: '正規の書き起こし', none: '(書き起こしなし)' },
  };
  const w = DICT[lang] || DICT.en;
  const pr = (pid && cfg.presences && cfg.presences[pid]) || null;
  if (!pr && !opts.conv) return '<p>' + esc(w.none) + '</p>';
  const pv = (pr && pr.presence) || {}, meta = (pr && pr.meta) || {};
  const convs = cfg.conversations || [];
  const conv = opts.conv ? convs.find(c => c.id === opts.conv) : convs.find(c => c.id === pv.transcriptConv) || convs.find(c => c._src === pid && c.pov !== 'visitor');
  if (!conv) return '<p>' + esc(w.none) + '</p>';
  const H = Math.min(4, Math.max(1, +opts.h || 2)), hx = k => 'h' + Math.min(6, H + k);
  const actor = id => (cfg.actors && cfg.actors[id]) || { name: id, handle: id };
  const who = id => { const a = actor(id); return '<b>' + esc(LL(a.name, lang) || id) + '</b> <span class="h">@' + esc(a.handle || id) + '</span>'; };
  const gifCap = id => { const g = cfg.gifs && cfg.gifs[id]; return g ? LL(g.caption, lang) || id : id; };
  const slug = s => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const base = opts.idPrefix || ('t-' + slug(conv.id));
  const roman = id => /^[IVXLC]+$/.test(id);
  const actTitle = a => {
    const ti = LL(a.title, lang);
    if (a.id === 'CODA') return w.coda + (ti && ti !== w.coda && ti !== 'Coda' ? ' — ' + ti : '');
    if (a.branch) return w.branch + ' ' + a.id + (ti ? ' — ' + ti : '');
    if (roman(a.id)) return (lang === 'ja' ? w.act + a.id + '幕' : w.act + ' ' + a.id) + (ti ? ' — ' + ti : '');
    return ti || a.id;
  };
  const line = n => {
    switch (n.type) {
      case 'msg': {
        let s = who(n.from) + ' — ';
        const tx = LL(n.text, lang);
        if (tx) s += esc(tx);
        if (n.gif) s += (tx ? ' ' : '') + '<span class="tr-gif">[' + esc(w.gif) + ': “' + esc(gifCap(n.gif)) + '”]</span>';
        if (n.poll && n.poll.options) s += ' <span class="tr-poll">[' + esc(w.poll) + ': ' + n.poll.options.map(o => esc(LL(o, lang))).join(' / ') + ']</span>';
        if (n.react && n.react.length) s += ' <span class="tr-react">(' + n.react.map(e => ':' + esc(e) + ':').join(' ') + ')</span>';
        let out = '<li class="tr-msg">' + s + '</li>';
        if (n.note && LL(n.note, lang)) out += '<li class="tr-note"><i>' + esc(w.note) + ':</i> ' + esc(LL(n.note, lang)) + '</li>';
        return out;
      }
      case 'sys': return '<li class="tr-sys"><i>[' + esc(w.sys) + ']</i> ' + esc(LL(n.text, lang)) + '</li>';
      case 'choice': return '<li class="tr-choice"><i>' + esc(w.choice) + ' — ' + esc(LL(n.prompt, lang)) + ':</i> ' +
        (n.options || []).map(o => esc(o.act || o.goto || '') + ' “' + esc(LL(o.label, lang)) + '”').join(' · ') + '</li>';
      case 'react': return '<li class="tr-act-react">' + who(n.by) + ' ' + esc(w.reacts) + ' :' + esc(n.emote) + ':</li>';
      case 'unsend': return '<li class="tr-unsend">' + who(n.from) + ' ' + esc(w.unsend) + '</li>';
      case 'edit': return '<li class="tr-edit">' + who(n.from) + ' ' + esc(w.edit) + ': “' + esc(LL(n.text, lang)) + '”</li>';
      case 'listen': return '<li class="tr-listen"><i>' + esc(w.listen) + '</i></li>';
      case 'goto': return '<li class="tr-goto"><i>→ ' + esc(w.goto) + ' ' + esc(n.act) + '</i></li>';
      case 'inquire': return '<li class="tr-inquire">' + who(n.from || 'fackt') + ' — <i>[' + esc(pr && pr.spirit ? w.sinquire : pr && pr.autonomous ? w.ainquire : w.inquire) + ']</i></li>';
      case 'breathe': return '<li class="tr-breathe"><i>' + esc(String(w.breathe).replace('{n}', Math.max(1, Math.min(9, +n.count || 3))).replace('{s}', Math.round(Math.max(2000, +n.ms || 8000) / 1000))) + '</i></li>';
      default: return '';
    }
  };
  const list = nodes => { const items = nodes.map(line).filter(Boolean).join('\n'); return items ? '<ul class="tr-lines">\n' + items + '\n</ul>' : ''; };
  const heading = opts.title != null ? LL(opts.title, lang) : LL(meta.title, lang) || LL(conv.title, lang) || pid || conv.id;
  let html = '<header class="tr-head"><' + hx(0) + ' id="' + base + '">' + esc(w.title) + ' — ' + esc(heading) + '</' + hx(0) + '>\n';
  const sum = opts.summary != null ? LL(opts.summary, lang) : pv.geoSummary ? LL(pv.geoSummary, lang) : '';
  if (sum) html += '<p class="tr-sum">' + esc(sum) + '</p>\n';
  const usesTokens = conv.acts.some(a => a.nodes.some(n => /\{\{\w+\}\}/.test(JSON.stringify(n.text || ''))));
  if (usesTokens) html += '<p class="tr-tokens">' + esc(w.tokens) + '</p>\n';
  if (conv.acts.some(a => a.nodes.some(n => /\{\{(psi|observed|echoes|questions)\}\}/.test(JSON.stringify(n.text || ''))))) html += '<p class="tr-tokens">' + esc(w.qtokens) + '</p>\n';
  if (conv.acts.some(a => a.nodes.some(n => /\{\{(sparks|heat|reflections)\}\}/.test(JSON.stringify(n.text || ''))))) html += '<p class="tr-tokens">' + esc(w.atokens) + '</p>\n';
  if (conv.acts.some(a => a.nodes.some(n => /\{\{(clarity|pauses|syntheses)\}\}/.test(JSON.stringify(n.text || ''))))) html += '<p class="tr-tokens">' + esc(w.stokens) + '</p>\n';
  html += '</header>\n';
  let open = false;
  for (const a of conv.acts) {
    const id = base + '-' + slug(a.id);
    if (!a.branch) {
      if (open) html += '</section>\n';
      html += '<section class="tr-act" id="' + id + '" aria-labelledby="' + id + '-h">\n<' + hx(1) + ' id="' + id + '-h">' + esc(actTitle(a)) + '</' + hx(1) + '>\n' + list(a.nodes) + '\n';
      open = true;
    } else {
      html += '<section class="tr-branch" id="' + id + '" aria-labelledby="' + id + '-h">\n<' + hx(2) + ' id="' + id + '-h">' + esc(actTitle(a)) + '</' + hx(2) + '>\n' + list(a.nodes) + '\n</section>\n';
    }
  }
  if (open) html += '</section>\n';
  return html;
}
