"""Load every field kit and exercise the register and key through the story."""
from lib import *
with game() as g:
    g.evaluate("ASH.start('story')")
    sim(g, .6)
    shot(g, 'field')
    result = g.evaluate("""async () => {
      const {loadModel} = await import('./people.js');
      const {createStory} = await import('./story.js');
      const {T} = await import('./engine.js');
      const kits = ['hero','vale','warden','oracle','titan'].every(name =>
        loadModel(name).geo.every(geo => {
          const a = geo.attributes;
          return geo.index.array.every(i => i < a.position.count) &&
            a.skinIndex.array.every(i => i < 21) && a.position.array.every(Number.isFinite);
        }));
      const scene = new T.Scene(), noop=()=>{};
      const story = createStory({T,scene,spawn:()=>({p:new T.Vector3()}),notify:noop,
        gain:noop,timeOfDay:noop,sound:noop});
      const [book,relay] = scene.children, lever = relay.children[0];
      const player = {p:new T.Vector3(),hp:50,max:100};
      const tick = () => story.tick(1/30,player,true,{role:'vale',hp:0},[],[]);
      tick();
      const visible = book.visible && relay.visible;
      player.p.copy(story.target); tick();
      player.p.copy(story.target); tick();
      let moved = false;
      for(let i=0;i<370 && story.stage==='send';i++){
        tick(); moved ||= lever.rotation.z < -.1;
      }
      const sent = story.stage==='choir' && !book.visible && lever.rotation.z===0;
      story.reset();
      return {kits,visible,moved,sent,reset:!book.visible && !relay.visible};
    }""")
    for label, ok in result.items(): check(label, ok)
    g.evaluate("""ASH.start('outbreak'); for(const [i,name] of ['warden','oracle','titan'].entries()){
      const f=ASH.spawn(name); f.rise=0; f.p.copy(ASH.player.p);
      f.p.x+=(i-1)*2.5; f.p.z-=5; f.yaw=Math.PI;
    }""")
    sim(g,.1)
    shot(g,'bosses')
done()
