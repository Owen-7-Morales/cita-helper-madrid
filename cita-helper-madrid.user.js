// ==UserScript==
// @name         Cita Extranjeria Helper
// @namespace    daoyeet.cita
// @version      0.43.10
// @description  Adaptación personal para Madrid, toma de huellas TIE, con ruta Cl@ve y seguimiento limitado.
// @match        https://icp.administracionelectronica.gob.es/*
// @updateURL    https://raw.githubusercontent.com/Owen-7-Morales/cita-helper-madrid/main/cita-helper-madrid.user.js
// @downloadURL  https://raw.githubusercontent.com/Owen-7-Morales/cita-helper-madrid/main/cita-helper-madrid.user.js
// @run-at       document-idle
// @noframes
// @grant        GM_notification
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

// Adaptación independiente para uso personal a partir de Cita Extranjeria Helper 0.43
// (DaoYeeT, https://github.com/DaoYeeT/cita-extranjeria-helper).
// Solo controles visibles, una sesión; nunca autentica, resuelve CAPTCHA, confirma ni elude bloqueos.
(() => {
  'use strict';
  // Los documentos incrustados comparten sessionStorage con la pestaña principal.
  // Nunca pueden iniciar, detener o modificar el seguimiento.
  if(window.top !== window.self || document.getElementById('cita0431')) return;
  const INTERVAL = 10 * 60 * 1000;
  const ACTION_DELAY = 1200;
  const SESSION_MAX = 8 * 60 * 60 * 1000;
  const KEY = 'citaMadrid0431Session';
  const GLOBAL = 'citaMadrid0431Control';
  const now = () => Date.now();
  const read = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; }
  };
  const shared = () => {
    try { return GM_getValue(GLOBAL, {}); } catch { return {}; }
  };
  const setShared = value => GM_setValue(GLOBAL, value);
  let s = read();
  const generation=crypto.randomUUID();
  let leaving=false, copied=false;
  s.generation=generation;
  sessionStorage.setItem(KEY,JSON.stringify(s));
  let timer, countdown, watchdog, domTimer, domRetries=0, navigating = false;
  const currentPage = () => !leaving && read().generation===generation;
  const save = () => { if(currentPage()) { s.generation=generation; sessionStorage.setItem(KEY,JSON.stringify(s)); } };
  const cancelTimers = () => { clearTimeout(timer); clearTimeout(watchdog); clearTimeout(domTimer); clearInterval(countdown); };
  window.addEventListener('pagehide',()=>{ leaving=true; cancelTimers(); },{once:true});
  window.addEventListener('pageshow',event=>{
    if(event.persisted && leaving) {
      cancelTimers();
      const p=document.getElementById('cita0431');
      if(p) p.remove();
      const n=document.createElement('div');
      n.textContent='Cita Helper: página restaurada. Abre el inicio oficial en esta misma pestaña para reanudar.';
      Object.assign(n.style,{position:'fixed',bottom:'14px',right:'14px',zIndex:'2147483647',padding:'12px',background:'#142336',color:'#fff'});
      document.body.append(n);
    }
  });
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const parts = location.pathname.split('/').filter(Boolean).map(part => part.toLowerCase());
  const routes = ['icpplus','icpplustiem','icpplustieb'];
  const pages = ['index.html','index','acopcdirect','acinfo','acentrada','acvalidarentrada','accitar','acofertarcita','acverformulario','salirinicio','infogenerica','citar','selectsede'];
  const stage = parts.length === 2 && routes.includes(parts[0]) && pages.includes(parts[1]) ? parts[1] : '';
  let text = norm(document.body.innerText);
  const rendered = el => !!el && el.isConnected &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible' &&
    !el.closest('[hidden],[aria-hidden="true"]');
  const visible = el => rendered(el) && !el.disabled;
  const get = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)].filter(visible);
  const label = el => norm(el.value || el.innerText || el.textContent || el.getAttribute('aria-label'));
  const buttons = () => all('button,input[type="button"],input[type="submit"],a,[role="button"],[onclick]').filter(e => !e.closest('#cita0431'));
  const byLabel = re => {
    const found = buttons().filter(e => re.test(label(e)));
    const leaf = found.filter(e => !found.some(other => other !== e && e.contains(other)));
    return leaf.length === 1 ? leaf[0] : null;
  };
  const preferred = (id,re) => {
    const e=get(id);
    return visible(e) ? e : byLabel(re);
  };
  const selectMatching = re => {
    const selects = all('select').filter(el => [...el.options].some(o => !o.disabled && o.value && re.test(norm(o.textContent))));
    return selects.length === 1 ? selects[0] : null;
  };
  const choose = (el,re) => {
    if (!visible(el)) return false;
    const matches = [...el.options].filter(o => !o.disabled && o.value && re.test(norm(o.textContent)));
    if (matches.length !== 1) return false;
    if(el.value === matches[0].value) return true; // no provocar otro envío de la oficina ya elegida
    el.value = matches[0].value;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
    return el.value === matches[0].value;
  };
  const provinceRx = /^madrid(?: *\([^)]+\))?$/;
  const procedureRx = {test: name => name.includes('toma de huellas') && (name.includes('tarjeta') || name.includes('tie') || name.startsWith('policia'))};
  const officeRx = /^(?:cualquier oficina|todas las oficinas|cualquiera)$/;
  const startRoutes = ['index.html','index','acopcdirect','salirinicio'];
  const hasMadridQuery = () => new URLSearchParams(location.search).get('p') === '28';
  const provinceForm = () => startRoutes.includes(stage) &&
    (!!selectMatching(provinceRx) || norm(document.body.innerText).includes('provincias disponibles'));
  const madridProcedurePage = () => ['citar','selectsede','acopcdirect'].includes(stage) &&
    (hasMadridQuery() || s.madrid === true || all('input').some(e => norm(e.value) === 'madrid')) &&
    !!selectMatching(procedureRx);
  const knownStart = () => provinceForm() || madridProcedurePage();
  const resumePage = () => knownStart() || ['acinfo','acentrada'].includes(stage);
  const canResume = () => !s.active && !s.awaitingResult &&
    ['wait','cycle','auth','review'].includes(s.phase) && Number(s.done)>0 &&
    Number(s.done)<Number(s.max) && resumePage();
  // Se tolera la carga tardía de controles; solo se lee el DOM, sin peticiones ni recargas.
  function retryDOM(message) {
    if(domRetries>=8) return stop(message+' No se reintentará.',true);
    domRetries++; update('Esperando los controles de la página…');
    clearTimeout(domTimer); domTimer=setTimeout(safe(run,'la lectura de la página'),750);
  }
  function claveControl() {
    const title=/^presentacion con cl@ve(?:\s|$)/;
    const matches=buttons().filter(e => [e.value,e.innerText,e.textContent,e.getAttribute('aria-label')].some(v=>title.test(norm(v))));
    const leaf=matches.filter(e=>!matches.some(other=>other!==e && e.contains(other)));
    return leaf.length===1 ? leaf[0] : null;
  }
  const slotsRx = /\ben este momento no hay citas disponibles\b/;
  const BLOCK = /\b403\b|\b429\b|forbidden|access denied|acceso denegado|too many requests|demasiadas peticiones|requested url was rejected|support id|ha excedido|excedido el (?:numero|tiempo)|bloqueo de acceso|intente(?:lo)? mas tarde|servicio no disponible/;
  const EXPIRED = /sesion (?:ha )?(?:caducado|caducada|expirado|expirada|finalizado)|inicie de nuevo (?:la solicitud|el proceso)/;
  const navStatus = performance.getEntriesByType('navigation')[0]?.responseStatus;
  const blocked = () => BLOCK.test(norm(document.body?.innerText)) || [403,429,503].includes(navStatus);
  const authControls = () => all('input[type="password"],input[name*="codigoVerificacion" i],#txtCodigoVerificacion,#captcha,input[name*="captcha" i],iframe[src*="captcha" i]').length > 0;
  const oldGuard = () => {
    try {
      const raw = GM_getValue('citaGuardV1', '') || localStorage.getItem('citaGuardV1');
      const guard = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw;
      return !!(guard?.manualHold || guard?.blockedUntil > now());
    } catch { return true; }
  };
  const notify = msg => {
    try { GM_notification({title:'Cita Helper Madrid · 0.43.10',text:msg,timeout:15000}); } catch {}
  };
  const tone = () => {
    try {
      const ac = new AudioContext(), oscillator = ac.createOscillator(), gain = ac.createGain();
      oscillator.frequency.value = 700; gain.gain.value = 0.08;
      oscillator.connect(gain); gain.connect(ac.destination);
      oscillator.start(); oscillator.stop(ac.currentTime + 0.4);
      oscillator.onended = () => ac.close();
    } catch {}
  };

  const panel = document.createElement('section');
  panel.id = 'cita0431';
  Object.assign(panel.style,{position:'fixed',right:'14px',bottom:'14px',zIndex:'2147483647',width:'310px',maxWidth:'calc(100vw - 28px)',background:'#142336',color:'#fff',padding:'15px',borderRadius:'12px',boxShadow:'0 4px 20px #0006',font:'14px/1.45 Arial,sans-serif',textAlign:'left'});
  const header = document.createElement('strong'); header.textContent = 'Cita Helper Madrid · 0.43.10'; panel.append(header);
  const sub = document.createElement('div'); sub.textContent = 'Toma de huellas TIE · Cl@ve · Cualquier oficina'; sub.style.cssText = 'font-size:12px;color:#c5d5e6;margin:5px 0'; panel.append(sub);
  const status = document.createElement('div'); status.style.cssText='padding:10px;background:#233951;border-radius:6px;margin:9px 0;white-space:pre-line'; panel.append(status);
  const makeButton = (title,fn) => {
    const b = document.createElement('button'); b.type='button'; b.textContent=title;
    b.style.cssText='display:block;width:100%;margin-top:7px;padding:8px;border:0;border-radius:6px;background:#e7f0ff;color:#10243b;font:600 13px Arial;cursor:pointer'; b.addEventListener('click',fn); panel.append(b); return b;
  };
  const pilot = makeButton('Iniciar prueba · 2 consultas',() => start(2));
  const follow = makeButton('Iniciar seguimiento · 6 consultas',() => start(6));
  const recover = makeButton('Reanudar consulta pendiente',resumePending);
  const resume = makeButton('Continuar tras revisar datos',() => {
    if (!s.active || !s.paused || s.phase !== 'review') return;
    if (stage !== 'acentrada') return stop('La página de datos ha cambiado.');
    s.paused = false; save(); run();
  });
  const halt = makeButton('Detener',() => stop('Detenido por el usuario.'));
  const tst = makeButton('Probar notificación',() => { tone(); notify('Alerta de prueba. No significa que exista una cita.'); });
  const note = document.createElement('small'); note.textContent='Intervalo: al menos 10 min entre consultas. Mantén esta pestaña abierta y el equipo despierto. No confirma reservas.'; note.style.cssText='display:block;color:#b9c9d8;margin-top:8px;font-size:11px'; panel.append(note);
  document.body.append(panel);
  const update = message => {
    status.textContent = message + (s.active ? '\nConsultas realizadas: '+s.done+'/'+s.max : '');
    pilot.style.display = follow.style.display = s.active ? 'none' : 'block';
    halt.style.display = s.active ? 'block' : 'none';
    recover.style.display = canResume() ? 'block' : 'none';
    resume.style.display = s.active && s.paused && s.phase === 'review' && stage === 'acentrada' ? 'block' : 'none';
  };
  const stop = (message, alarm = false, security = false) => {
    cancelTimers();
    if(!currentPage()) return;
    s.active=false; s.paused=false; s.message=message; save();
    const g=shared();
    if (security || g.owner===s.owner) setShared({...g,owner:null,until:0,hold:security || !!g.hold});
    update(message);
    if(alarm) { notify(message); tone(); }
  };
  const ensureCurrent = () => {
    if(currentPage()) return true;
    cancelTimers();
    if(!leaving) {
      // No tocar la sesión de otro documento ni reintentar el envío.
      status.textContent='La sesión de esta página cambió. Regresa al inicio oficial en esta misma pestaña para reanudar.';
      pilot.style.display=follow.style.display=recover.style.display=resume.style.display=halt.style.display='none';
      notify('Cambió la sesión de la página. No se realizará un envío.');
    }
    return false;
  };
  const safe = (fn,description) => () => {
    try { fn(); }
    catch(error) {
      if(ensureCurrent()) stop('Error técnico en '+description+': '+String(error?.name || 'Error')+'. No se repetirá la acción.',true);
    }
  };
  const owns = () => {
    const g=shared();
    return !!s.owner && g.owner===s.owner && !g.hold && g.until>now();
  };
  function start(max) {
    if(s.active) return;
    if(blocked() || oldGuard() || shared().hold) return stop('Hay una señal de bloqueo. No se realizará ninguna consulta automática.',true,true);
    if(!startRoutes.includes(stage) && !['acinfo','acentrada'].includes(stage) && !madridProcedurePage()) return update('Abre el inicio de cita previa o la página de datos Cl@ve antes de iniciar.');
    const g=shared();
    if(g.owner && g.until>now()) return update('Ya existe una sesión activa. No se abrirá otra.');
    if(g.last && now()-g.last<INTERVAL) return update('Aún no han pasado 10 minutos desde la última solicitud automática.');
    s={generation,active:true,phase:'cycle',paused:false,done:0,max,started:now(),owner:crypto.randomUUID(),steps:0,madrid:hasMadridQuery() || madridProcedurePage()};
    setShared({...g,owner:s.owner,until:now()+SESSION_MAX}); save(); run();
  }
  function resumePending() {
    if(!canResume()) return update('No hay una consulta pendiente que pueda reanudarse.');
    if(blocked() || oldGuard() || shared().hold) return stop('Hay una señal de bloqueo. No se realizará ninguna consulta automática.',true,true);
    const g=shared();
    if(g.owner && g.until>now()) return update('Ya existe una sesión activa. No se abrirá otra.');
    const due=Math.max(Number(s.next)||0,(g.last || 0)+INTERVAL);
    if(due>now() && !knownStart()) return update('Aún no han pasado 10 minutos. Vuelve al inicio del portal para esperar.');
    s.active=true; s.paused=false; s.owner=crypto.randomUUID(); s.started=now(); s.steps=0;
    s.phase=due>now()?'wait':'cycle'; s.next=Math.max(due,now());
    setShared({...g,owner:s.owner,until:now()+SESSION_MAX}); save(); run();
  }
  function click(resolve,description,verify=()=>true,beforeClick=()=>true) {
    if(navigating || !ensureCurrent()) return;
    if(s.steps>=12) return stop('Límite de pasos alcanzado sin obtener resultado.',true);
    navigating=true;
    update(description+'…');
    let attempts=0;
    const act=()=>{
      if(!ensureCurrent()) return;
      if(!s.active) return;
      if(blocked() || oldGuard() || shared().hold) return stop('Bloqueo o limitación detectados. No se reintentará.',true,true);
      if(!owns()) return stop('Se perdió la sesión de seguimiento. No se enviará el formulario.',true);
      if(EXPIRED.test(norm(document.body.innerText))) return stop('La sesión oficial ha caducado. Identifícate manualmente.',true);
      if(!verify()) return stop('La selección o los datos han cambiado. Revisa antes de continuar.',true);
      const el=resolve();
      if(!visible(el)) {
        if(++attempts>8) return stop('No se encuentra el botón para '+description+'. Continúa manualmente.',true);
        update('Esperando que esté disponible el botón: '+description);
        timer=setTimeout(safe(act,description),750); return;
      }
      if(!beforeClick()) return;
      s.steps++; save();
      el.click();
      watchdog=setTimeout(() => {
        if(s.active && currentPage()) stop('No se confirmó el cambio de página tras '+description+'. No se repetirá la acción.',true);
      },45000);
    };
    timer=setTimeout(safe(act,description),ACTION_DELAY);
  }
  function waiting() {
    clearInterval(countdown);
    const tick=() => {
      if(!ensureCurrent() || !s.active) return clearInterval(countdown);
      if(!owns() || now()-s.started>SESSION_MAX) return stop('Seguimiento terminado.');
      const left=Math.max(0,Math.ceil((s.next-now())/1000));
      update('Sin citas en la última consulta.\nPróxima consulta: '+new Date(s.next).toLocaleTimeString('es-ES')+' ('+Math.ceil(left/60)+' min)');
      if(left===0) {
        clearInterval(countdown);
        if(now()-s.next>600000) return stop('La espera se interrumpió. Inicia de nuevo manualmente.',true);
        s.phase='cycle'; s.steps=0; delete s.next; save(); run();
      }
    };
    countdown=setInterval(safe(tick,'la espera'),1000); safe(tick,'la espera')();
  }
  function result() {
    const g=shared();
    s.done++; s.message='Sin citas disponibles.';
    setShared({...g,last:now()});
    s.awaitingResult=false; delete s.requestPhase;
    save();
    if(s.done>=s.max) return stop('Seguimiento finalizado: '+s.done+' consultas sin citas.');
    // El portal ofrece una salida normal. Nunca repetir el POST ni recargar el resultado.
    const exit=preferred('btnSalir',/^salir$/);
    if(!visible(exit)) return stop('Sin citas, pero no se reconoce la salida. No habrá reintento.',true);
    s.phase='wait'; s.next=now()+INTERVAL; save(); click(()=>preferred('btnSalir',/^salir$/),'Sin citas. Volviendo al inicio');
  }
  function pauseReview(message) {
    s.phase='review'; s.paused=true; s.message=message; save(); update(message); notify(message);
  }
  const exactId = v => norm(v).replace(/[^a-z0-9]/g,'');
  function applicant() {
    const id=get('idPresentador'), name=get('desPresentador'), appId=get('txtIdCitado'), appName=get('txtDesCitado'), country=get('txtPaisNac'), nie=get('rdbTipoDocNie');
    const copy=get('btnCopiar');
    if(!id?.value || !name?.value || !rendered(appId) || !rendered(appName) || !rendered(country) || !rendered(nie)) return retryDOM('No se reconoce al titular autenticado. Completa Cl@ve manualmente.');
    if(!nie.checked || exactId(id.value)!==exactId(appId.value) || norm(name.value)!==norm(appName.value)) {
      if(!copied && visible(copy) && !appId.value && !appName.value) {
        copied=true;
        copy.click(); // botón oficial para copiar los datos del titular identificado
      }
    }
    if(s.country && (!country.value || country.value==='0')) {
      choose(country,{test: value => value === s.country});
    }
    const option=country.selectedOptions[0];
    if(!nie.checked || !appId.value || exactId(id.value)!==exactId(appId.value) || norm(name.value)!==norm(appName.value) || !option || !option.value || option.value==='0' || /seleccion|elija/.test(norm(option.textContent))) {
      return pauseReview('Revisa el formulario del titular, selecciona NIE y nacionalidad. Después pulsa Continuar.');
    }
    s.country=norm(option.textContent); // only the user's selected nationality, for the current tab session
    s.phase='cycle'; s.paused=false; save();
    click(()=>preferred('btnEnviar',/^aceptar$/),'Datos del titular verificados',()=>{
      const i=get('idPresentador'), n=get('desPresentador'), ai=get('txtIdCitado'), an=get('txtDesCitado'), c=get('txtPaisNac');
      return !!i?.value && !!n?.value && !!get('rdbTipoDocNie')?.checked && exactId(i.value)===exactId(ai?.value) &&
        norm(n.value)===norm(an?.value) && s.country===norm(c?.selectedOptions[0]?.textContent);
    },()=>{
      // El formulario autenticado puede llevar directamente a acCitar. Registrar
      // el intento ANTES de pulsar Aceptar, incluso si hay navegación inmediata.
      const g=shared();
      if(s.awaitingResult || (g.last && now()-g.last<INTERVAL)) {
        stop('No se enviará otra consulta mientras haya una pendiente o no hayan pasado 10 minutos.'); return false;
      }
      setShared({...g,last:now()});
      s.awaitingResult=true; s.requestPhase='applicant'; save();
      return true;
    });
  }
  function run() {
    if(!ensureCurrent()) return;
    if(!s.active) return update(canResume() ? 'Consulta anterior sin citas. Puedes reanudar la consulta pendiente.' : s.message || 'Listo. Inicia una prueba o el seguimiento.');
    text=norm(document.body.innerText);
    if(blocked() || oldGuard() || shared().hold) return stop('Bloqueo o limitación detectados. No se reintentará.',true,true);
    if(!owns() || now()-s.started>SESSION_MAX) return stop('Sesión de seguimiento finalizada.');
    if(EXPIRED.test(text)) return stop('La sesión oficial ha caducado. Identifícate de nuevo manualmente.',true);
    if(all('input[name="rdbCita"]').length) return stop('¡Horarios ofrecidos! Revisa la fecha y completa la cita manualmente.',true);
    if(authControls() || visible(get('btnConfirmar'))) return stop('Se necesita una acción personal: autenticación, verificación o confirmación.',true);
    if(s.paused) return update(s.message);
    const province=selectMatching(provinceRx), procedure=selectMatching(procedureRx);
    if(s.phase==='wait') {
      if(!knownStart()) return retryDOM('El portal no regresó a una selección reconocida.');
      return waiting();
    }
    if(startRoutes.includes(stage) || madridProcedurePage() || ['citar','selectsede'].includes(stage) && (hasMadridQuery() || s.madrid)) {
      if(procedure) {
        if(!madridProcedurePage()) return stop('No se pudo verificar que el trámite corresponde a Madrid.',true);
        s.madrid=true; save();
        const office=selectMatching(officeRx);
        if(office && !officeRx.test(norm(office.selectedOptions[0]?.textContent))) {
          if(!choose(office,officeRx)) return stop('Revisa la selección de oficina.',true);
          // Cambiar la oficina puede provocar una navegación oficial a selectSede.
          // No enviar un segundo formulario automáticamente en la misma pantalla.
          update('Oficina seleccionada. Esperando la respuesta del portal…');
          return retryDOM('No se confirmó el cambio de oficina.');
        }
        if(!choose(procedure,procedureRx)) return stop('No se pudo identificar un único trámite de huellas.',true);
        return click(()=>preferred('btnAceptar',/^aceptar$/),'Trámite de toma de huellas',()=>{
          const p=selectMatching(procedureRx), o=selectMatching(officeRx);
          return madridProcedurePage() && procedureRx.test(norm(p?.selectedOptions[0]?.textContent)) &&
            (!o || officeRx.test(norm(o.selectedOptions[0]?.textContent)));
        });
      }
      if(province && choose(province,provinceRx)) {
        s.madrid=true; save();
        return click(()=>preferred('btnAceptar',/^aceptar$/),'Provincia Madrid',()=>provinceRx.test(norm(selectMatching(provinceRx)?.selectedOptions[0]?.textContent)));
      }
      return retryDOM('Selector de provincia o trámite no reconocido.');
    }
    if(stage==='acinfo') {
      if(s.phase==='auth') return update('Pulsa Presentación con Cl@ve y completa la identificación si se solicita. El seguimiento continúa al regresar.');
      const cl=claveControl();
      if(!cl) {
        s.phase='auth'; save();
        update('Pulsa Presentación con Cl@ve. Continuaré cuando regreses al formulario.');
        notify('Se necesita entrar mediante Cl@ve. No se ha realizado otra consulta.');
        return;
      }
      return click(claveControl,'Abriendo la vía oficial de Cl@ve');
    }
    if(stage==='acentrada') { if(s.phase==='auth') {s.phase='cycle'; save();} return applicant(); } // nunca clasificar un aviso de este formulario como falta de citas
    if(stage==='acvalidaentrada' || stage==='acvalidarentrada') {
      const ask=byLabel(/^solicitar cita$/);
      if(!ask) return stop('No se reconoce Solicitar cita. Continúa manualmente.',true);
      if(!s.awaitingResult || s.requestPhase!=='applicant') return stop('No se reconoce una solicitud iniciada en esta sesión. Continúa manualmente.',true);
      return click(()=>byLabel(/^solicitar cita$/),'Consultando citas',()=>s.awaitingResult && s.requestPhase==='applicant',()=>{
        // Este paso opcional pertenece a la misma consulta ya iniciada; no
        // crear una segunda consulta ni repetir el envío.
        const g=shared();
        setShared({...g,last:now()});
        s.requestPhase='solicitar'; save();
        return true;
      });
    }
    if(stage==='accitar' && s.awaitingResult && ['applicant','solicitar'].includes(s.requestPhase) && slotsRx.test(text) && visible(preferred('btnSalir',/^salir$/))) return result();
    if(['accitar','acofertarcita','acverformulario','citar'].includes(stage)) return stop('El portal muestra una pantalla de cita. Revísala: la disponibilidad aún no está confirmada.',true);
    return stop('Página no reconocida. No se harán acciones automáticas.',true);
  }
  try {
    if(blocked()) stop('Bloqueo o limitación detectados. No se reintentará.',true,true);
    else run();
  } catch {
    stop('Error del asistente. Se detiene sin reintentar.',true);
  }
})();
