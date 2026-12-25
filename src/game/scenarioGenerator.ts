import { ENTITY_CATALOG } from './entities';
import { AnomalyKind, EntityKind, FloorScenario, JumpscareKind } from './types';

const HUMAN_PASSENGERS: EntityKind[] = [
  'oddiy_yolovchi',
  'ayol_yolovchi',
  'bola_yolovchi',
  'keksa_yolovchi',
];

const ALL_MONSTERS: EntityKind[] = [
  'motopila_qotil',
  'devor_yirtqich',
  'uydan_chiquvchi',
  'niqobli_egizak',
  'suyak_yirtqich',
  'shift_parazit',
  'qonli_qoshtirnoq',
  'soya_odam',
  'qiyshiq_bosh',
  'yuzsiz_kuzatuvchi',
  'emaklovchi',
  'eshik_qoli',
  'oyna_arvohi',
  'tebranuvchi_shakl',
  'qonli_shifokor',
  'kop_kozli',
  'qichqiruvchi_ayol',
  'lift_mexanigi',
  'qora_soya_tuman',
];

const AMBUSH_CAPABLE_MONSTERS: EntityKind[] = [
  'motopila_qotil',
  'uydan_chiquvchi',
  'suyak_yirtqich',
  'shift_parazit',
  'qonli_qoshtirnoq',
  'soya_odam',
  'qiyshiq_bosh',
  'emaklovchi',
  'qonli_shifokor',
  'eshik_qoli',
  'qora_soya_tuman',
];

const SIDE_SWARM_MONSTERS: EntityKind[] = [
  'uydan_chiquvchi',
  'emaklovchi',
  'soya_odam',
  'suyak_yirtqich',
  'eshik_qoli',
  'qonli_qoshtirnoq',
];

const ANOMALIES: AnomalyKind[] = [
  'blood_floor',
  'inverted_gravity_bulbs',
  'mirror_haunt',
  'blackout_cab',
  'whispering_doors',
];

const JUMPSCARES: JumpscareKind[] = [
  'door_face',
  'corridor_sprint',
  'door_jam',
  'blackout_inside',
  'face_morph',
  'mirror_behind',
  'elevator_drop',
  'skull_lunge',
  'ceiling_drop',
  'cleaver_ambush',
  'chainsaw_breach',
  'wall_smash',
  'side_door_ambush',
];

export class ScenarioDirector {
  private monsterBag: EntityKind[] = [];
  private jumpscareBag: JumpscareKind[] = [];
  private lastMonster: EntityKind | null = null;
  private lastJumpscare: JumpscareKind | null = null;

  private pickMonster(level: number): EntityKind {
    // Progressive unlock across levels 1..50 (new monsters available immediately from level 2+)
    const unlockedCount = Math.min(ALL_MONSTERS.length, 9 + Math.floor(level * 0.45));
    const pool = ALL_MONSTERS.slice(0, unlockedCount);

    if (this.monsterBag.length === 0) {
      this.monsterBag = [...pool].sort(() => Math.random() - 0.5);
    }

    let picked = this.monsterBag.pop()!;
    if (picked === this.lastMonster && pool.length > 1) {
      const alt = pool.find((m) => m !== picked);
      if (alt) picked = alt;
    }
    this.lastMonster = picked;
    return picked;
  }

  public pickJumpscare(): JumpscareKind {
    if (this.jumpscareBag.length === 0) {
      this.jumpscareBag = [...JUMPSCARES].sort(() => Math.random() - 0.5);
    }
    let j = this.jumpscareBag.pop()!;
    if (j === this.lastJumpscare && JUMPSCARES.length > 1) {
      const alt = JUMPSCARES.find((x) => x !== j);
      if (alt) j = alt;
    }
    this.lastJumpscare = j;
    return j;
  }

  public generateFloor(floor: number, level: number, allowPassenger = true): FloorScenario {
    const theme: FloorScenario['corridorTheme'] =
      level <= 12 ? 'rust' : level <= 25 ? 'morgue' : level <= 38 ? 'asylum' : 'abyss';

    // Floor 50 (level 1) opens safely with a passenger; descending deeper escalates sharply!
    const dangerChance = Math.min(0.9, 0.64 + level * 0.006);
    const isDangerous = level <= 1 ? false : Math.random() < dangerChance;

    if (!isDangerous) {
      const hasNormalHuman = allowPassenger && (level <= 1 ? true : Math.random() < 0.84);
      const pickedHuman = hasNormalHuman
        ? HUMAN_PASSENGERS[Math.floor(Math.random() * HUMAN_PASSENGERS.length)]
        : null;
      return {
        floor,
        level,
        isDangerous: false,
        entityKind: pickedHuman,
        breachEvent: 'none',
        anomaly: 'none',
        corridorTheme: theme,
        description: pickedHuman
          ? `${ENTITY_CATALOG[pickedHuman].name} liftga chiqmoqda.`
          : 'Yo‘lak bo‘sh va tinch ko‘rinmoqda.',
        threatHint: 'Xavf sezilmasa — PASTGA ▼ tugmasini bosing.',
      };
    }

    const ambushBehindHuman = level >= 2 && Math.random() < 0.36;
    const entityKind = ambushBehindHuman
      ? AMBUSH_CAPABLE_MONSTERS[Math.floor(Math.random() * AMBUSH_CAPABLE_MONSTERS.length)]
      : this.pickMonster(level);

    const decoyHumanKind = ambushBehindHuman
      ? HUMAN_PASSENGERS[Math.floor(Math.random() * HUMAN_PASSENGERS.length)]
      : undefined;

    // Determine dramatic breach event (wall smash, apartment door burst, or chainsaw door breach)
    let breachEvent: FloorScenario['breachEvent'] = 'none';
    if (entityKind === 'motopila_qotil') {
      breachEvent = 'chainsaw_door';
    } else if (entityKind === 'devor_yirtqich') {
      breachEvent = 'wall_smash';
    } else if (entityKind === 'uydan_chiquvchi' || (!ambushBehindHuman && level >= 2 && Math.random() < 0.35)) {
      breachEvent = 'side_doors';
    } else if (!ambushBehindHuman && level >= 3 && Math.random() < 0.25) {
      breachEvent = 'wall_smash';
    }

    // Spawn 1-2 extra flanking monsters on harder floors so multiple monsters attack together!
    const extraMonsters: EntityKind[] = [];
    if (level >= 2) {
      const extraCount = level >= 12 && Math.random() < 0.45 ? 2 : Math.random() < 0.65 ? 1 : 0;
      for (let i = 0; i < extraCount; i++) {
        extraMonsters.push(
          SIDE_SWARM_MONSTERS[Math.floor(Math.random() * SIDE_SWARM_MONSTERS.length)],
        );
      }
    }

    const useAnomaly = !ambushBehindHuman && level >= 2 && Math.random() < Math.min(0.74, 0.38 + level * 0.008);
    const anomaly = useAnomaly
      ? ANOMALIES[Math.floor(Math.random() * ANOMALIES.length)]
      : 'none';

    return {
      floor,
      level,
      isDangerous: true,
      entityKind,
      extraMonsters,
      ambushBehindHuman,
      decoyHumanKind,
      breachEvent,
      anomaly,
      corridorTheme: theme,
      description: ambushBehindHuman && decoyHumanKind
        ? `${ENTITY_CATALOG[decoyHumanKind].name} orqasidagi ${ENTITY_CATALOG[entityKind].name}`
        : ENTITY_CATALOG[entityKind].name,
      threatHint: ambushBehindHuman
        ? 'Odam orqasidan mahluq quvib kelayotgan edi! Odam kirgach eshikni tez yoping!'
        : ENTITY_CATALOG[entityKind].hint,
    };
  }
}
