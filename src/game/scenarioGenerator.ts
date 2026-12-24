import { ENTITY_CATALOG } from './entities';
import { AnomalyKind, EntityKind, FloorScenario, JumpscareKind } from './types';

const HUMAN_PASSENGERS: EntityKind[] = [
  'oddiy_yolovchi',
  'ayol_yolovchi',
  'bola_yolovchi',
];

const ALL_MONSTERS: EntityKind[] = [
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
  'suyak_yirtqich',
  'shift_parazit',
  'qonli_qoshtirnoq',
  'soya_odam',
  'qiyshiq_bosh',
  'emaklovchi',
  'qonli_shifokor',
  'eshik_qoli',
  'qora_soya_tuman',
  'yuzsiz_kuzatuvchi',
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
];

export class ScenarioDirector {
  private monsterBag: EntityKind[] = [];
  private jumpscareBag: JumpscareKind[] = [];
  private lastMonster: EntityKind | null = null;
  private lastJumpscare: JumpscareKind | null = null;

  private pickMonster(floor: number): EntityKind {
    // Progressive unlock across floors 1..50 (new terrors available right away from floor 2+)
    const unlockedCount = Math.min(ALL_MONSTERS.length, 7 + Math.floor(floor * 0.45));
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

  public generateFloor(floor: number, allowPassenger = true): FloorScenario {
    const theme: FloorScenario['corridorTheme'] =
      floor <= 12 ? 'rust' : floor <= 25 ? 'morgue' : floor <= 38 ? 'asylum' : 'abyss';

    // Harder survival curve: Floor 1 introduces safe passenger boarding, Floor 2+ escalates rapidly!
    const dangerChance = Math.min(0.86, 0.58 + floor * 0.007);
    const isDangerous = floor === 1 ? false : Math.random() < dangerChance;

    if (!isDangerous) {
      const hasNormalHuman = allowPassenger && (floor === 1 ? true : Math.random() < 0.78);
      const pickedHuman = hasNormalHuman
        ? HUMAN_PASSENGERS[Math.floor(Math.random() * HUMAN_PASSENGERS.length)]
        : null;
      return {
        floor,
        isDangerous: false,
        entityKind: pickedHuman,
        anomaly: 'none',
        corridorTheme: theme,
        description: pickedHuman
          ? `${ENTITY_CATALOG[pickedHuman].name} liftga chiqmoqda.`
          : 'Yo‘lak bo‘sh va tinch ko‘rinmoqda.',
        threatHint: 'Xavf sezilmasa — KEYINGI QAVAT tugmasini bosing.',
      };
    }

    // Ambush behind human! A man, woman, or small child walks up while a monster lurks right behind them!
    const ambushBehindHuman = floor >= 2 && Math.random() < 0.4;
    const entityKind = ambushBehindHuman
      ? AMBUSH_CAPABLE_MONSTERS[Math.floor(Math.random() * AMBUSH_CAPABLE_MONSTERS.length)]
      : this.pickMonster(floor);
    const decoyHumanKind = ambushBehindHuman
      ? HUMAN_PASSENGERS[Math.floor(Math.random() * HUMAN_PASSENGERS.length)]
      : undefined;

    const useAnomaly = !ambushBehindHuman && floor >= 2 && Math.random() < Math.min(0.72, 0.38 + floor * 0.008);
    const anomaly = useAnomaly
      ? ANOMALIES[Math.floor(Math.random() * ANOMALIES.length)]
      : 'none';

    return {
      floor,
      isDangerous: true,
      entityKind,
      ambushBehindHuman,
      decoyHumanKind,
      anomaly,
      corridorTheme: theme,
      description: ambushBehindHuman && decoyHumanKind
        ? `${ENTITY_CATALOG[decoyHumanKind].name} orqasidagi ${ENTITY_CATALOG[entityKind].name}`
        : ENTITY_CATALOG[entityKind].name,
      threatHint: ambushBehindHuman
        ? 'Odamning orqasidan mahluq kelayotgan edi! Eshikni yopish kerak edi!'
        : ENTITY_CATALOG[entityKind].hint,
    };
  }
}
