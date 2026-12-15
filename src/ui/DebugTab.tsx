import { ENEMY_BY_KEY } from '../data/enemies';
import { addJobXp, maxMana, nextProfUses, takeJob } from '../sim/magic';
import { MAX_JOB_LEVEL, jobXpToNext } from '../data/jobs';
import type { Colonist } from '../sim/types';
import type { Game } from '../game';
import { DEBUG_SPEEDS, TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { THING_BY_KEY } from '../data/things';
import { SKILLS, MAX_SKILL } from '../data/work';
import { RESEARCH } from '../data/research';
import { downAnimal, spawnHerd } from '../sim/animals';
import { threatPoints } from '../sim/wealth';
import { NATURAL_ANIMALS as ANIMALS } from '../data/animals';
import { spawnRaid } from '../sim/enemies';
import { RAID_TYPES } from '../data/enemies';
import { EVENTS, fireRandomEvent } from '../sim/events';
import { FACTIONS } from '../data/factions';
import { spawnTrader } from '../sim/visitors';
import { recruitPrisoner } from '../sim/enemies';
import { SKIES } from '../data/weather';
import { setSky, strikeLightning } from '../sim/weather';
import { ignite } from '../sim/fire';
import { spawnSummons } from '../sim/summon';
import { newColonist } from '../sim/world';
import { DRAFT_SPECIES, GIVEN_NAMES } from '../data/species';

const EVENT_LABEL: Record<string, string> = {
  wanderer: '旅人', trader: '行商人', cargo: '荷車', meteor: '魔石の流星', meteorite: '隕石', blight: '枯れ病', weather: '寒波/熱波',
  request: '頼みごと', allyGift: '贈り物', herd: '動物の群れ', raid: '襲撃（今の規模）', stray: 'はぐれ動物',
};

/** 開発・調整用の機能。リリース時は非表示にする想定 */
export function DebugTab({ game }: { game: Game }) {
  const w = game.world;
  const anchor = () => {
    const c = w.colonists[0];
    return c ? [c.x, c.y] : [Math.floor(w.width / 2), Math.floor(w.height / 2)];
  };
  const skip = (ticks: number, label: string) => {
    const ms = game.skip(ticks);
    game.addLog(`[デバッグ] ${label}進めました（${Math.round(ms)}ms）`);
  };
  const give = (items: Record<string, number>, label: string) => {
    const [x, y] = anchor();
    for (const [k, n] of Object.entries(items)) w.dropItem(x, y, k, n);
    game.addLog(`[デバッグ] ${label}を住人の近くに置きました`);
  };
  const act = (fn: () => void, label: string) => () => {
    fn();
    w.version++;
    game.addLog(`[デバッグ] ${label}`);
  };

  const mages = () => {
    const sel = game.selection;
    const one = sel?.kind === 'colonist' ? w.colonists.find((c) => c.id === sel.id) : undefined;
    return one ? [one] : w.colonists;
  };
  const jobLv = (c: Colonist, n: number) => {
    for (const j of c.magic?.jobs ?? []) {
      let need = 0;
      for (let l = c.magic!.levels[j].level; l < Math.min(MAX_JOB_LEVEL, c.magic!.levels[j].level + n); l++) need += jobXpToNext(l);
      need -= c.magic!.levels[j].xp;
      addJobXp({ ...c, magic: { ...c.magic!, jobs: [j] } } as Colonist, w, need);
    }
  };
  const profUp = (c: Colonist) => {
    for (const [k, s] of Object.entries(c.magic?.spells ?? {})) {
      const next = nextProfUses(c.magic!, k);
      if (next !== null) s.uses = next;
    }
  };

  return (
    <div>
      <p class="build">版：{__BUILD__}</p>
      <h3>新しい種族（試し。ゲームの抽選には出ない）</h3>
      <div class="tools">
        {DRAFT_SPECIES.map((sp) => (
          <button class="tool" onClick={act(() => {
            const [ax, ay] = anchor();
            const [x, y] = w.findWalkableNear(ax, ay);
            const used = new Set(w.colonists.map((c) => c.name));
            const name = GIVEN_NAMES.find((n) => !used.has(n)) ?? `${sp.name}${w.nextId}`;
            w.colonists.push(newColonist(w, name, sp.key, x, y));
          }, `${sp.name}の住人を加えました`)}>{sp.name}の住人{sp.body ? '' : '（見た目だけ）'}</button>
        ))}
      </div>
      <h3>見た目・特性・衣服</h3>
      <div class="tools">
        <button class="tool" onClick={() => game.openModal('looks')}>見た目カタログ・キャラの大きさ</button>
        <button class="tool" onClick={() => game.openModal('traits')}>特性の一覧</button>
        <button class="tool" onClick={() => game.openModal('apparel')}>衣服カタログ</button>
      </div>
      <h3>天気・火事</h3>
      <div class="tools">
        {SKIES.map((k) => (
          <button class={`tool ${w.sky.kind === k.key ? 'on' : ''}`} onClick={act(() => setSky(w, k.key), `天気: ${k.name}`)}>{k.icon}{k.name}</button>
        ))}
        <button class="tool" onClick={act(() => {
          const [x, y] = anchor();
          strikeLightning(w, w.idx(Math.min(w.width - 1, x + 3), y));
        }, '住人の近くに落雷')}>⚡落雷</button>
        <button class="tool" onClick={act(() => {
          const [x, y] = anchor();
          let n = 0;
          for (let dy = -6; dy <= 6 && !n; dy++) for (let dx = -6; dx <= 6 && !n; dx++) if (w.inBounds(x + dx, y + dy) && ignite(w, w.idx(x + dx, y + dy), 0.6)) n++;
        }, '住人の近くに火をつけた')}>🔥着火</button>
        <button class="tool" onClick={act(() => {
          w.fires.map.clear();
          w.fires.version++;
        }, '火を全部消した')}>火を消す</button>
        <button class="tool" onClick={act(() => {
          for (let i = 0; i < w.snow.length; i++) w.setSnow(i, 0);
          w.snowAny = false;
        }, '雪を消した')}>雪を消す</button>
      </div>
      <h3>超高速</h3>
      <div class="tools">
        {DEBUG_SPEEDS.map((s) => (
          <button class={`tool ${game.speed === s ? 'on' : ''}`} onClick={() => game.setSpeed(s)}>×{s}</button>
        ))}
        <button class="tool" onClick={() => game.setSpeed(1)}>通常に戻す</button>
      </div>
      <h3>時間を進める（一瞬で計算）</h3>
      <div class="tools">
        <button class="tool" onClick={() => skip(TICKS_PER_HOUR, '1時間')}>+1時間</button>
        <button class="tool" onClick={() => skip(TICKS_PER_HOUR * 6, '6時間')}>+6時間</button>
        <button class="tool" onClick={() => skip(TICKS_PER_DAY, '1日')}>+1日</button>
        <button class="tool" onClick={() => skip(TICKS_PER_DAY * 3, '3日')}>+3日</button>
        <button class="tool" onClick={() => skip(TICKS_PER_DAY * 15, '15日（1季節）')}>+15日</button>
      </div>
      <h3>資源を出す</h3>
      <div class="tools">
        <button class="tool" onClick={() => give({ wood: 100 }, '木材100')}>木材+100</button>
        <button class="tool" onClick={() => give({ stone: 100 }, '石材100')}>石材+100</button>
        <button class="tool" onClick={() => give({ potato: 30, rice: 30, wheat: 30, flour: 30, berry: 30, egg: 20, milk: 20, honey: 20, meat: 60, cacao: 20 }, '食材各30')}>食材 各+30</button>
        <button class="tool" onClick={() => give({ soup: 10 }, '野菜スープ10')}>料理+10</button>
        <button class="tool" onClick={() => give({ manastone: 30 }, '魔石30')}>魔石+30</button>
        <button class="tool" onClick={() => give({ liquidmana: 300 }, '液化マナ300')}>液化マナ+300</button>
        <button class="tool" onClick={() => give({ magiccircuit: 10, manaweave: 50 }, '魔法回路10・マナウィーブ50')}>魔法回路+10・マナウィーブ+50</button>
        <button class="tool" onClick={() => give({ iron: 40 }, 'スチール40')}>スチール+40</button>
        <button class="tool" onClick={() => give({ jade: 30, mithril: 30, gold: 30, adamant: 30 }, '珍しい鉱石各30')}>珍しい鉱石 各+30</button>
        <button class="tool" onClick={() => give({ lightleather: 60, tanned: 60, heavyleather: 60 }, '革各60')}>革 各+60</button>
        <button class="tool" onClick={() => give({ barkcloth: 60, moonsilk: 60, aethercloth: 60 }, '布各60')}>布 各+60</button>
        <button class="tool" onClick={() => give({ egg: 20, milk: 20 }, '卵・ミルク各20')}>卵・ミルク+20</button>
      </div>
      <h3>研究・家畜</h3>
      <div class="tools">
        <button
          class="tool"
          onClick={act(() => {
            w.research.done = RESEARCH.map((r) => r.key);
            w.research.current = null;
          }, '研究をすべて完了しました')}
        >
          研究を全部完了
        </button>
        {ANIMALS.map((a) => (
          <button class="tool" onClick={() => (spawnHerd(w, a.key), w.version++)}>
            {a.name}を呼ぶ
          </button>
        ))}
      </div>
      <h3>戦闘</h3>
      {(() => {
        const t = threatPoints(w);
        return (
          <p class="muted small">
            脅威ポイント {Math.round(t.total)}（資産{Math.round(t.wealth)}銀→{Math.round(t.fromWealth)}・住人{Math.round(t.fromColonists)}・適応−{Math.round(t.adapt * 100)}%）・次の脅威まで{((w.nextThreatAt - w.tick) / TICKS_PER_DAY).toFixed(1)}日
          </p>
        );
      })()}
      <div class="tools">
        {RAID_TYPES.map((r) => (
          <button class="tool" onClick={() => (spawnRaid(w, r.key), w.version++)}>{r.name}を呼ぶ</button>
        ))}
        <button class="tool" onClick={act(() => w.enemies.filter((e) => e.state === 'raid').forEach((e) => w.downEnemy(e)), '敵を全員ダウンさせました')}>
          敵を全員ダウン
        </button>
        <button
          class="tool"
          onClick={act(() => {
            const c = w.colonists[0];
            if (!c) return;
            for (const p of ['lleg', 'rleg', 'larm', 'torso'] as const) w.hurtColonist(c, 19, 'cut', p);
          }, '住人1人にけがを負わせてダウンさせました')}
        >
          住人をダウン
        </button>
        <button
          class="tool"
          onClick={act(() => {
            for (const c of w.colonists) for (const p of ['lleg', 'rleg', 'larm', 'rarm', 'torso', 'torso'] as const) if (!c.downed) w.hurtColonist(c, 30, 'bruise', p);
            for (const a of w.animals) if (a.tame && !a.downed) downAnimal(w, a);
          }, '住人と家畜を全員ダウンさせました（打撲）')}
        >
          全員ダウン
        </button>
        <button class="tool" onClick={act(() => w.colonists[0] && w.hurtColonist(w.colonists[0], 50, 'cut', 'rarm'), '住人1人の右腕を失わせました')}>
          右腕を失う
        </button>
        <button class="tool" onClick={() => give({ prosthetic: 2 }, '魔導義肢')}>魔導義肢</button>
        <button class="tool" onClick={() => give({ sword: 1, shortbow: 1, staff: 1, plate: 1, charm: 1 }, '装備セット')}>
          装備セット
        </button>
      </div>
      <h3>出来事・外交</h3>
      <div class="tools">
        <button class="tool" onClick={act(() => fireRandomEvent(w), 'ランダムな出来事')}>ランダム</button>
        {EVENTS.map((e) => (
          <button class="tool" onClick={act(() => fireRandomEvent(w, e.key), `出来事: ${e.key}`)}>{EVENT_LABEL[e.key] ?? e.key}</button>
        ))}
        {FACTIONS.filter((f) => f.trades).map((f) => (
          <button class="tool" onClick={act(() => spawnTrader(w, f.key), `${f.name}の行商人`)}>{f.name}の行商人</button>
        ))}
        <button class="tool" onClick={act(() => FACTIONS.forEach((f) => w.addGoodwill(f.key, 20, 'デバッグ')), '友好度+20')}>友好度+20</button>
        <button class="tool" onClick={act(() => w.enemies.filter((e) => e.state === 'prisoner').forEach((e) => recruitPrisoner(w, e)), '捕虜を全員仲間に')}>捕虜を仲間に</button>
        <button class="tool" onClick={act(() => {
          for (const a of w.colonists) for (const b of w.colonists) if (a !== b) a.rel[b.id] = Math.min(100, (a.rel[b.id] ?? 0) + 30);
        }, '全員の好感度+30')}>好感度+30</button>
        <button class="tool" onClick={() => give({ silver: 500 }, '銀貨500')}>銀貨500</button>
      </div>
      <h3>魔法・ジョブ <span class="muted small">（選択中の住人。選んでいなければ全員）</span></h3>
      <div class="tools">
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'apprentice')), '見習いに就かせました')}>見習いに就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'mage')), '魔導士に就かせました')}>魔導士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'healer')), '癒術士に就かせました')}>癒術士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'druid')), '自然術士に就かせました')}>自然術士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'enchanter')), '付与術士に就かせました')}>付与術士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'summoner')), '召喚士に就かせました')}>召喚士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'necromancer')), '闇魔導士に就かせました')}>闇魔導士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'chrono')), '時空術士に就かせました')}>時空術士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'blaster')), '爆裂魔導士に就かせました')}>爆裂魔導士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'astrologer')), '占星術士に就かせました')}>占星術士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'swordmage')), '魔剣士に就かせました')}>魔剣士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'heavy')), '魔導重装に就かせました')}>魔導重装に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'paladin')), '聖騎士に就かせました')}>聖騎士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'shadow')), '潜影兵に就かせました')}>潜影兵に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'commander')), '指揮官に就かせました')}>指揮官に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'redmage')), '赤魔道士に就かせました')}>赤魔道士に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => takeJob(c, w, 'blade')), '閃刀鬼に就かせました')}>閃刀鬼に就く</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => jobLv(c, 1)), 'ジョブLv+1')}>ジョブLv+1</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => jobLv(c, 10)), 'ジョブLv+10')}>ジョブLv+10</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => c.magic && (c.magic.mana = maxMana(c.magic))), 'マナを全回復しました')}>マナ全回復</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => profUp(c)), '魔法の熟練度+1')}>熟練度+1</button>
        <button class="tool" onClick={act(() => mages().forEach((c) => Object.values(c.magic?.spells ?? {}).forEach((s) => (s.ready = 0))), '魔法の間隔をリセットしました')}>間隔リセット</button>
        <button class="tool" onClick={() => give({ awakenseed: 2 }, '目覚めの種')}>目覚めの種</button>
        <button class="tool" onClick={() => give({ magebook: 1 }, '魔導士の書')}>魔導士の書</button>
        <button class="tool" onClick={() => give({ healbook: 1 }, '癒術士の書')}>癒術士の書</button>
        <button class="tool" onClick={() => give({ naturebook: 1 }, '自然術士の書')}>自然術士の書</button>
        <button class="tool" onClick={() => give({ enchantbook: 1 }, '付与術士の書')}>付与術士の書</button>
        <button class="tool" onClick={() => give({ summonbook: 1 }, '召喚士の書')}>召喚士の書</button>
        <button class="tool" onClick={() => give({ darkbook: 1 }, '闇魔導士の書')}>闇魔導士の書</button>
        <button class="tool" onClick={() => give({ chronobook: 1 }, '時空術士の書')}>時空術士の書</button>
        <button class="tool" onClick={() => give({ blastbook: 1 }, '爆裂魔導士の書')}>爆裂魔導士の書</button>
        <button class="tool" onClick={() => give({ starbook: 1 }, '占星術士の書')}>占星術士の書</button>
        <button class="tool" onClick={() => give({ swordbook: 1 }, '魔剣士の書')}>魔剣士の書</button>
        <button class="tool" onClick={() => give({ heavybook: 1 }, '魔導重装の書')}>魔導重装の書</button>
        <button class="tool" onClick={() => give({ holybook: 1 }, '聖騎士の書')}>聖騎士の書</button>
        <button class="tool" onClick={() => give({ shadowbook: 1 }, '潜影兵の書')}>潜影兵の書</button>
        <button class="tool" onClick={() => give({ commandbook: 1 }, '指揮官の書')}>指揮官の書</button>
        <button class="tool" onClick={() => give({ redbook: 1 }, '赤魔道士の書')}>赤魔道士の書</button>
        <button class="tool" onClick={() => give({ lightbook: 1 }, '閃刀鬼の書')}>閃刀鬼の書</button>
        <button
          class="tool"
          onClick={act(() => {
            const [x, y] = anchor();
            w.dropCorpse(x + 2, y, 'corpse_human', '名もなき盗賊');
            w.dropCorpse(x + 2, y + 1, 'corpse_human', '古びた骸', 20);
            w.dropCorpse(x + 3, y, 'corpse_graywolf');
            w.dropCorpse(x + 3, y + 1, 'corpse_ogre');
          }, '死体を4つ置きました（人・白骨・狼・大鬼）')}
        >
          死体4つ
        </button>
        <button
          class="tool"
          onClick={act(() => {
            const c = mages()[0];
            if (c) for (const k of ['fairy', 'golem', 'devil', 'dragon']) spawnSummons(w, c, k, 10, c.x, c.y);
          }, '召喚獣を4種呼びました（熟練度10）')}
        >
          召喚獣4種
        </button>
        <button
          class="tool"
          onClick={act(() => {
            // 選択中（いなければ全員）の住人に、いろいろな傷と食中毒
            for (const c of mages()) {
              w.hurtColonist(c, 12, 'cut');
              w.hurtColonist(c, 10, 'bruise');
              c.poisonUntil = w.tick + 30000;
            }
          }, 'けがと食中毒を負わせました')}
        >けが＋食中毒</button>
        <button
          class="tool"
          onClick={act(() => {
            // 人型の襲撃者を全員、魔導士 Lv40（全部の魔法・マナ満タン）にする
            for (const e of w.enemies) {
              if (e.state !== 'raid' || !ENEMY_BY_KEY[e.def].humanoid) continue;
              const m = (e.magic = { mana: 0, jobs: [], levels: { mage: { level: 40, xp: 0 }, apprentice: { level: 40, xp: 0 } }, spells: {} });
              takeJob(e, null, 'mage');
              takeJob(e, null, 'apprentice');
              m.mana = maxMana(m);
            }
          }, '襲撃者を魔導士にしました')}
        >襲撃者を魔導士に</button>
        <button class="tool" onClick={() => give({ manaberry: 100 }, 'マナベリー')}>マナベリー100</button>
      </div>
      <h3>状態をいじる</h3>
      <div class="tools">
        <button
          class="tool"
          onClick={act(() => {
            for (const c of w.colonists) Object.assign(c.needs, { food: 1, rest: 1, mood: 0.8, hp: 100 });
          }, '全員の欲求を回復しました')}
        >
          欲求を全回復
        </button>
        <button
          class="tool"
          onClick={act(() => {
            for (const c of w.colonists) for (const s of SKILLS) c.skills[s.key].level = Math.min(MAX_SKILL, c.skills[s.key].level + 5);
          }, '全員のスキルを+5しました')}
        >
          全スキル+5
        </button>
        <button
          class="tool"
          onClick={act(() => {
            for (const th of w.things.values()) {
              const d = THING_BY_KEY[th.def];
              if (d.crop || d.regrowDays) th.growth = 1;
            }
          }, '作物と茂みを実らせました')}
        >
          作物を全部実らせる
        </button>
        <button
          class="tool"
          onClick={act(() => {
            for (const th of [...w.things.values()]) if (th.bp) w.finishBlueprint(th);
          }, '設計図をすべて完成させました')}
        >
          設計図を即完成
        </button>
      </div>
    </div>
  );
}
