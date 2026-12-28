# Effects inside Atlas's own canvas (pixi): over the map and Atlas's lighting, under the tokens' bars, with the tokens
# cut out of them (they stand on top); the TV gets them from it.
# Run from the stand-in folder: needs pixi.html, pixi.min.js, page.js, video-pixi.js and the JB2A webms there.
import hashlib
import base64, io, sys
from PIL import Image
from playwright.sync_api import sync_playwright
DIR = sys.argv[1] if len(sys.argv) > 1 else '/tmp/claude-0/sfx'
P = F = 0
def ok(c, name, info=None):
    global P, F
    if c: P += 1; print('  ok  ', name)
    else: F += 1; print('  FAIL', name, info if info is not None else '')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'file://{DIR}/pixi.html'); pg.wait_for_function('window.videoReady', timeout=20000); pg.wait_for_timeout(300)
    for n in ['Darkness_01_Black_600x600.webm', 'WallOfFire_01_Yellow_200x100.webm', 'TestRay_01_Regular_Red_30ft_1600x400.webm']:
        d = base64.b64encode(open(f'{DIR}/{n}', 'rb').read()).decode()
        pg.evaluate("([n,d])=>{window.binaries=window.binaries||{};const s=atob(d);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);window.binaries['jb2a/'+n]=u.buffer;}", [n, d])
    pg.evaluate("""(()=>{const n=Date.now();
      plugin.cast({id:'d1',map:'cave.atlasmap',name:'Darkness',shape:'radius',size:15,at:{x:560,y:680},file:'jb2a/Darkness_01_Black_600x600.webm',colour:'#000',lasting:true,started:n});
      plugin.cast({id:'w1',map:'cave.atlasmap',name:'Wall of Fire',shape:'wall',size:60,width:1,at:{x:900,y:300},points:[{x:0,y:0},{x:420,y:0},{x:420,y:300}],file:'jb2a/WallOfFire_01_Yellow_200x100.webm',colour:'#f80',lasting:true,started:n});
      plugin.cast({id:'c1',map:'cave.atlasmap',name:'Cone',shape:'cone',size:30,angle:90,at:{x:1610,y:420},dir:2.4,colour:'#3fa8ff',colour2:'#ff3355',lasting:true,started:n});
      plugin.wake()})()""")
    pg.wait_for_timeout(2500)
    order = pg.evaluate("window.__pixiViewport.children.map(c=>c.label)")
    ok(order == ['map', 'sfx-spell-effects', 'tokens', 'sfx-on-creatures', 'sfx-over-tokens', 'lighting', 'token-ui'], 'in Atlas’s canvas: over the map, under every token (whatever its size); effects on a creature just over the tokens; all under the lighting and the bars', order)
    FX = "window.__pixiViewport.children.find(c=>c.label==='sfx-spell-effects').children.find(c=>c.label==='sfx-effects')"
    # spells over the tokens, as chosen: an instant one moves over them, a lasting one stays under
    TOP = "window.__pixiViewport.children.find(c=>c.label==='sfx-over-tokens')"
    pg.evaluate("plugin.settings.above='instant'; plugin.cast({id:'i1',map:'cave.atlasmap',name:'Boom',shape:'radius',size:10,at:{x:700,y:700},colour:'#f80',lasting:false,started:Date.now()}); plugin.wake()")
    pg.wait_for_timeout(300)
    ok(pg.evaluate(TOP + ".children.length") == 1 and pg.evaluate(FX + ".children.length") >= 3, '“instant spells and bolts over the tokens”: the burst over them, the lasting ones still under', [pg.evaluate(TOP + ".children.length"), pg.evaluate(FX + ".children.length")])
    pg.evaluate("plugin.settings.above='all'; plugin.wake()"); pg.wait_for_timeout(300)
    ok(pg.evaluate(TOP + ".children.length") >= 3, '“all over them”: lasting ones too', pg.evaluate(TOP + ".children.length"))
    pg.evaluate("plugin.settings.above='none'; plugin.effects=plugin.effects.filter(e=>e.id!=='i1'); plugin.wake()"); pg.wait_for_timeout(300)
    ok(pg.evaluate(TOP + ".children.length") == 0, 'back to under the tokens')
    try: pg.wait_for_function(FX + ".children.length>=3 && " + FX + ".children.every(c=>c.children.length>=1)", timeout=8000)
    except Exception: pass
    kids = pg.evaluate(FX + ".children.map(c=>c.children.length)")
    ok(len(kids) == 3 and all(k >= 1 for k in kids) and max(kids) > 3, 'each effect drawn (the wall as copies of its animation along it)', kids)
    ok(not pg.evaluate("[...document.querySelectorAll('.sfx-layer .sfx')].length"), 'nothing drawn over the canvas any more (that covered the tokens)')
    ok(not pg.evaluate("[...pdoc.querySelectorAll('.sfx')].length"), 'nor on the TV (it is a copy of Atlas’s canvas)')
    # the token over the darkness: the pixel where the wizard's token is, is his colour
    def at(x, y):
        # what is on the screen there (as Atlas's canvas shows it)
        sx, sy = pg.evaluate("([x,y])=>{const p=window.__pixiViewport.toScreen(x,y);const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+p.x*r.width/document.querySelector('canvas').width, r.top+p.y*r.height/document.querySelector('canvas').height]}", [x, y])
        im = Image.open(io.BytesIO(pg.screenshot(clip={'x': sx, 'y': sy, 'width': 1, 'height': 1})))
        return list(im.convert('RGB').getpixel((0, 0)))
    px = at(735, 805)
    ok(px[2] > px[0] + 25 and px[2] > 30, 'a token stands on top of a spell (its own colour shows, not the spell’s)', px)
    # an effect on a creature, on the hidden spy: drawn for the DM, not in the players' frame (Atlas doesn't draw him there)
    pg.evaluate("plugin.cast({id:'onspy',map:'cave.atlasmap',name:'Shield',shape:'emanation',size:0,on:true,token:'spy',at:{x:1300,y:520},colour:'#4af',lasting:true,started:Date.now()})"); pg.wait_for_timeout(400)
    hid = pg.evaluate("(()=>{const r=window.__renderer;const over=window.__pixiViewport.children.find(c=>c.label==='sfx-on-creatures');const show=dm=>{r.dmOverlays.forEach(o=>o.visible=dm);window.__tokenSprites.spy.visible=dm;window.__pixiApp.render();return over.children.map(c=>c.visible)};const a=show(true),b=show(false);show(true);return [a,b]})()")
    ok(hid[0] == [True] and hid[1] == [False], 'Shield on a hidden spy: the DM sees it; the players don’t (it would give him away)', hid)
    pg.evaluate("plugin.end('onspy')"); pg.wait_for_timeout(300)
    pg.evaluate("plugin.end('w1')"); pg.wait_for_timeout(800)
    kids = pg.evaluate(FX + ".children.length")
    ok(kids == 2, 'ended: gone from the canvas', kids)
    # moved: its sprite follows
    pg.evaluate("(()=>{const e=plugin.effects.find(e=>e.id==='c1');e.at={x:1000,y:500};plugin.wake()})()"); pg.wait_for_timeout(300)
    pos = pg.evaluate("(()=>{const l=" + FX + ";return l.children.map(c=>[Math.round(c.x),Math.round(c.y)])})()")
    ok(any(abs(x - 1000) < 200 and abs(y - 500) < 200 for x, y in pos), 'moved: follows', pos)
    pg.evaluate("plugin.endAllHere()"); pg.wait_for_timeout(800)
    ok(pg.evaluate("window.__pixiViewport.children.find(c=>c.label==='sfx-spell-effects')?.children.find(c=>c.label==='sfx-effects')?.children.length ?? 0") == 0, 'all ended: the canvas is as it was')
    pg.screenshot(path=f'{DIR}/pixi_after.png')
    # a bolt with JB2A's ray layout: the shot from the caster's middle to the target's, not squashed
    pg.evaluate("plugin.settings.showAim=false; plugin.cast({id:'ray',map:'cave.atlasmap',name:'Ray',shape:'line',size:60,width:5,at:{x:300,y:300},dir:0,file:'jb2a/TestRay_01_Regular_Red_30ft_1600x400.webm',colour:'#f00',lasting:true,started:Date.now()})"); pg.wait_for_timeout(1500)
    ry = pg.evaluate("(()=>{const l=" + FX + ";const n=l.children.find(c=>c.label==='sfx-effect'&&Math.abs(c.y-300)<1&&c.children.length);const sp=n.children[0];const sc=plugin.scaleOf(plugin.atlasTabs()[0]);return {nx:n.x,sx:sp.x,w:sp.width,h:sp.height,ppf:sc.cell/sc.feetPerCell}})()")
    L = 60 * ry['ppf']; k = L / 1200
    left = ry['nx'] + ry['sx'] - ry['w'] / 2
    ok(abs(left + 200 * k - 300) < 1 and abs(left + ry['w'] - 200 * k - (300 + L)) < 1 and abs(ry['h'] - 400 * k) < 1, 'a JB2A ray: its shot (200 px in from each end) from the caster’s middle to the target’s, the same scale both ways', [ry, left])
    # a video's see-through edges: as this machine gives them (read from its frames), not pixi's guess from a test video
    # of its own (wrong on some machines: crunchy, speckled, white); its frames put on it by the add-on
    vs = pg.evaluate("(async()=>{const s=" + FX + ".children[0].children[0].texture.source;let n=0;s.on('update',()=>n++);await new Promise(r=>setTimeout(r,1000));return [s.alphaMode,s._load===null,n]})()")
    ok(vs[0] == 'premultiply-alpha-on-upload' and vs[1] is True, 'a video: its edges read from its own frames (pixi doesn’t load or guess)', vs)
    ok(vs[2] >= 5, 'a video: each new frame reaches the canvas', vs)
    pg.evaluate("plugin.end('ray')")
    # a cone with art that isn't cone-shaped: kept inside the cone
    pg.evaluate("plugin.cast({id:'cm',map:'cave.atlasmap',name:'Fog cone',shape:'cone',size:30,angle:90,at:{x:300,y:600},dir:0,file:'jb2a/Darkness_01_Black_600x600.webm',colour:'#000',lasting:true,started:Date.now()})"); pg.wait_for_timeout(1200)
    cm = pg.evaluate("(()=>{const l=" + FX + ";const n=[...l.children].find(c=>c.children.some(k=>k.label==='sfx-cone-mask'));return n?[n.children[0].mask===n.children.find(k=>k.label==='sfx-cone-mask'), n.children.length]:null})()")
    ok(cm and cm[0] is True, 'a cone’s art is masked to the cone', cm)
    pg.evaluate("plugin.end('cm')")
    # the players see where the DM aims (when wanted): the area, drawn, in their frame only
    pg.evaluate("plugin.settings.showAim = true; plugin.place({name:'Fireball', key:'fb', area:{shape:'radius', size:20, from:'point', lasting:false}, colour:'#ff8800'})")
    sx, sy = pg.evaluate("(()=>{const p=window.__pixiViewport.toScreen(900,400);const c=document.querySelector('canvas');const r=c.getBoundingClientRect();return [r.left+p.x*r.width/c.width, r.top+p.y*r.height/c.height]})()")
    pg.mouse.move(sx, sy); pg.mouse.move(sx + 3, sy + 2); pg.wait_for_timeout(300)
    aim = pg.evaluate("(()=>{const r=window.__renderer;const l=" + FX + ";const n=l.children.find(c=>c.label==='sfx-aim');if(!n)return null;const vis=d=>{r.dmOverlays.forEach(o=>o.visible=d);window.__pixiApp.render();return n.visible};const dm=vis(true),pl=vis(false);r.dmOverlays.forEach(o=>o.visible=true);return [dm,pl,Math.round(n.x),Math.round(n.y)]})()")
    ok(aim and aim[0] is False and aim[1] is True and abs(aim[2] - 900) < 40 and abs(aim[3] - 400) < 40, 'aiming: the players’ frame shows the area where the DM points (the DM has the preview)', aim)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    ok(pg.evaluate("!(" + FX.replace(".children.find", "?.children.find") + ")?.children.some(c=>c.label==='sfx-aim')"), 'aiming stopped: gone from the players’ screen')
    pg.evaluate("plugin.settings.showAim = false; plugin.place({name:'Fireball', key:'fb', area:{shape:'radius', size:20, from:'point', lasting:false}, colour:'#ff8800'})")
    pg.mouse.move(sx, sy); pg.mouse.move(sx + 3, sy + 2); pg.wait_for_timeout(300)
    ok(pg.evaluate("!(" + FX.replace(".children.find", "?.children.find") + ")?.children.some(c=>c.label==='sfx-aim')"), 'not wanted (the default): the players see nothing until it is cast')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # a big drawn burst (a 90 ft breath, on a map with big squares): its picture is capped, so scaled up a lot to fit;
    # its burst's grow on top of that, not instead (it shrank to a patch in the middle of the cone)
    big = pg.evaluate("""(()=>{const t=plugin.atlasTab(); const g=t.renderer.getGridOptions; t.renderer.getGridOptions=()=>({size:200}); plugin.effects=[]; plugin.cast({id:'bigcone',map:'cave.atlasmap',name:'Fire Breath',shape:'cone',size:90,at:{x:1700,y:400},dir:Math.PI/2,colour:'#ff8a2a',lasting:false,started:Date.now()-900}); plugin.wake(); window.__g=g; return 0})()""")
    pg.wait_for_timeout(300)
    big = pg.evaluate("(()=>{for (const p of plugin.pixiPainters.values()) { const it=p.items.get('bigcone'); if (it) { const sp=it.sprites[0]; return [Math.round(sp.width), Math.round(sp.height)] } } return null})()")
    pg.evaluate("plugin.effects=[]; plugin.atlasTab().renderer.getGridOptions=window.__g; plugin.wake()")
    ok(big and big[0] > 3000 and big[1] > 2000, 'a 90 ft cone on a map of 200-pixel squares: drawn at its full size (about 3,600 long), not shrunk to its picture', big)
    ok(not errs, 'no errors', errs[:3])
    b.close()
# Atlas 0.20 on: its map is drawn only when something on it changes, and a video's new frame is no change it sees
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(f'file://{DIR}/pixi.html#atlas-strict'); pg.wait_for_function('window.videoReady', timeout=20000); pg.wait_for_timeout(300)
    for n in ['WallOfFire_01_Yellow_200x100.webm', 'Darkness_01_Black_600x600.webm']:
        d = base64.b64encode(open(f'{DIR}/{n}', 'rb').read()).decode()
        pg.evaluate("([n,d])=>{window.binaries=window.binaries||{};const s=atob(d);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);window.binaries['jb2a/'+n]=u.buffer;}", [n, d])
    pg.evaluate("""(()=>{const n=Date.now();
      plugin.cast({id:'w1',map:'cave.atlasmap',name:'Wall of Fire',shape:'wall',size:60,width:1,at:{x:900,y:300},points:[{x:0,y:0},{x:420,y:0}],file:'jb2a/WallOfFire_01_Yellow_200x100.webm',colour:'#f80',lasting:true,started:n});
      plugin.cast({id:'d1',map:'cave.atlasmap',name:'Darkness',shape:'radius',size:15,at:{x:560,y:680},file:'jb2a/Darkness_01_Black_600x600.webm',colour:'#000',lasting:true,started:n});
      plugin.wake()})()""")
    pg.wait_for_timeout(2500)
    shots = []
    for i in range(5):
        shots.append(hashlib.md5(pg.locator('#dm-canvas').screenshot()).hexdigest()); pg.wait_for_timeout(400)
    ok(len(set(shots)) >= 4, 'Atlas 0.20 on (draws only when asked): a wall and a sphere keep moving, not stills', len(set(shots)))
    b.close()
# drawn looks (no animation file): made of what the spell is (fire, frost, darkness…), and moving on their own
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(f'file://{DIR}/pixi.html#atlas-strict'); pg.wait_for_function('window.videoReady', timeout=20000); pg.wait_for_timeout(300)
    pg.evaluate("""(()=>{const n=Date.now();
      plugin.cast({id:'f1',map:'cave.atlasmap',name:'Wall of Fire',shape:'radius',size:20,at:{x:500,y:350},colour:'#ffb347',colour2:'#ff3d00',look:'fire',lasting:true,started:n});
      plugin.cast({id:'d2',map:'cave.atlasmap',name:'Darkness',shape:'radius',size:15,at:{x:1100,y:600},colour:'#2a1640',colour2:'#050208',lasting:true,started:n});
      plugin.cast({id:'w3',map:'cave.atlasmap',name:'Wall of Ice',shape:'wall',size:60,width:1,at:{x:900,y:950},points:[{x:0,y:0},{x:200,y:-60},{x:400,y:20}],colour:'#e6fbff',colour2:'#5ec8ff',lasting:true,started:n});
      plugin.wake()})()""")
    pg.wait_for_timeout(1500)
    looks = pg.evaluate("""(()=>{const out=[]; const walk=(n)=>{ if(n.label==='sfx-effect'){ const hd=n.children.filter(c=>c.label==='sfx-hd'), gl=n.children.filter(c=>c.label==='sfx-hd-glow'); if(hd.length) out.push({hd:hd.length, glow:gl.length, add:gl.every(c=>c.blendMode==='add'), w:hd[0].texture.source.width}); } for(const c of n.children||[]) walk(c)}; walk(window.__pixiViewport); return out})()""")
    ok(len(looks) == 3 and all(l['hd'] == 1 and 0 < l['w'] <= 320 for l in looks), 'drawn looks (HD): each one picture drawn live on the graphics card, for a sphere, a darkness and a wall', looks)
    ok(sorted(l['glow'] for l in looks) == [0, 1, 1] and all(l['add'] for l in looks), 'darkness is drawn dark (no light of its own), fire and frost glow (their light added over the map)', looks)
    shots = []
    for i in range(5):
        shots.append(hashlib.md5(pg.locator('#dm-canvas').screenshot()).hexdigest()); pg.wait_for_timeout(300)
    ok(len(set(shots)) >= 4, 'and they move by themselves (Atlas asked to draw each frame)', len(set(shots)))
    pg.evaluate("plugin.endAllHere ? plugin.endAllHere() : plugin.endMany(['f1','d2','w3'])"); pg.wait_for_timeout(1500)
    left = pg.evaluate("""(()=>{let n=0; const walk=(x)=>{ if(x.label==='sfx-look') n++; for(const c of x.children||[]) walk(c)}; walk(window.__pixiViewport); return n})()""")
    ok(left == 0, 'ended: their looks gone from the map', left)
    b.close()
# where HD can't run (a computer whose graphics have no WebGL2): Combat+'s Smooth look instead, never nothing
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    # (only Combat+'s own little canvas refused: Atlas's map still draws)
    pg.add_init_script("const g=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,o){ if(t==='webgl2'&&this.width===256&&this.id!=='dm-canvas') return null; return g.call(this,t,o); }")
    pg.goto(f'file://{DIR}/pixi.html#atlas-strict'); pg.wait_for_function('window.videoReady', timeout=20000); pg.wait_for_timeout(300)
    pg.evaluate("""(()=>{plugin.settings.drawnStyle='pixel'; const n=Date.now();
      plugin.cast({id:'s1',map:'cave.atlasmap',name:'Fireball',shape:'radius',size:20,at:{x:500,y:350},colour:'#ff6a1a',colour2:'#ffd04a',look:'fire',lasting:true,started:n});
      plugin.cast({id:'s2',map:'cave.atlasmap',name:'Darkness',shape:'radius',size:15,at:{x:1100,y:600},colour:'#2a1640',colour2:'#050208',lasting:true,started:n});
      plugin.wake()})()""")
    pg.wait_for_timeout(1500)
    fb = pg.evaluate("""(()=>{let smooth=0, hd=0; const walk=(x)=>{ if(x.label==='sfx-look') smooth++; if(x.label==='sfx-hd') hd++; for(const c of x.children||[]) walk(c)}; walk(window.__pixiViewport); return {smooth, hd}})()""")
    ok(fb == {'smooth': 2, 'hd': 0}, 'no WebGL2 for HD: the spells drawn the Smooth way instead (an old Pixel setting is HD, so Smooth too)', fb)
    shots = []
    for i in range(4):
        shots.append(hashlib.md5(pg.locator('#dm-canvas').screenshot()).hexdigest()); pg.wait_for_timeout(300)
    ok(len(set(shots)) >= 3, 'and they move', len(set(shots)))
    # a sphere along the grid as an octagon (5-10-5): its look kept inside that outline (masked), in Atlas's own canvas
    pg.evaluate("plugin.cast({id:'oct',map:'cave.atlasmap',name:'Fireball',shape:'radius',size:20,reach:'octagon',at:{x:1000,y:500},colour:'#ff2020',lasting:true,started:Date.now()}); plugin.wake()"); pg.wait_for_timeout(900)
    m = pg.evaluate(FX + ".children.map(n=>{const k=n.children.find(k=>k.label==='sfx-reach-mask');return k&&n.mask===k?[Math.round(k.width),Math.round(k.height)]:null}).filter(Boolean)")
    ok(m == [[560, 560]], 'a sphere along the grid (5-10-5): its look masked to an octagon as big as the spell (40 ft across)', m)
    pg.evaluate("plugin.end('oct')"); pg.wait_for_timeout(300)
    # a condition's aura with no spell out: drawn all the same (it was drawn only while some spell was out)
    ALL = "['sfx-spell-effects','sfx-on-creatures','sfx-over-tokens'].reduce((n,l)=>{const c=window.__pixiViewport.children.find(x=>x.label===l); const walk=(o)=>o.children.reduce((m,k)=>m+(k.visible!==false&&k.renderable!==false?1:0)+walk(k),0); return n+(c?walk(c):0)},0)"
    pg.evaluate("plugin.effects=[]; plugin.settings.caught=[]; plugin.wake()"); pg.wait_for_timeout(600)
    bare = pg.evaluate(ALL)
    pg.evaluate("plugin.atlasTab().store.getState().setTokensCondition(['wizard'],'charmed',true); plugin.wake()"); pg.wait_for_timeout(900)
    lit = pg.evaluate(ALL)
    ok(lit > bare, 'no spell out: a Charmed creature’s aura is still drawn', [bare, lit])
    pg.evaluate("plugin.atlasTab().store.getState().setTokensCondition(['wizard'],'charmed',false); plugin.wake()"); pg.wait_for_timeout(900)
    ok(pg.evaluate(ALL) <= bare, 'and taken away with the condition', [bare, pg.evaluate(ALL)])
    b.close()
print(f'\n{P} passed, {F} failed')
