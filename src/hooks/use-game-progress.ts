/**
 * Hook central de progression : détient l'état complet du jeu, applique
 * les gains hors-ligne au montage, sauvegarde automatiquement et expose
 * les actions de jeu (invocations, quêtes, bâtiments, mini-jeux).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GACHA,
  addFragments,
  addRyo,
  baseIdleRates,
  computeIdleGains,
  findNinja,
  gainExp,
  migrateState,
  pullGacha,
  pullMultiGacha,
  setTeam as setTeamState,
  type GachaMultiResult,
  type GachaResult,
  type PlayerState,
} from "../lib/game.ts";
import {
  deserialize,
  load,
  persist,
  serialize,
  type FullSave,
} from "../lib/game-save.ts";
import { decodeSave, encodeSave } from "../lib/save-transfer.ts";
import {
  claimDaily,
  dailyQuestsFor,
  rollDailies,
} from "../lib/dailies.ts";
import {
  ACHIEVEMENTS,
  claimAchievement,
  evaluateAchievements,
} from "../lib/achievements.ts";
import { CODEX_MILESTONES, claimCodex, type CodexContext } from "../lib/codex.ts";
import {
  claimGuildQuest,
  guildQuestFor,
  rollGuildQuest,
  weekKeyOf,
} from "../lib/guild-quest.ts";
import {
  buildingObjective,
  claimQuest,
  computeBuildingEffects,
  findBuilding,
  findQuest,
  findTitle,
  recordQuestEvent,
  startQuest,
  type BuildingId,
  type QuestProgressState,
  type Slot,
} from "../lib/rpg.ts";
import { buyItem, dismantleItem, enhanceItem, equipItem, findItem, sellItem, unequipSlot } from "../lib/market.ts";
import {
  claimStoryQuest as claimStory,
  findStoryQuest,
  startStoryQuest as beginStory,
} from "../lib/story-chapters.ts";
import {
  craftExpBonusPct,
  craftFragmentsMultiplier,
  craftRyoMultiplier,
  craftSeal as runCraft,
  craftedOf,
  findCraftSeal,
} from "../lib/seal-craft.ts";
import { pushChronicle } from "../lib/chronicle.ts";
import { bossAvailability, chapterOfBoss, findStoryBoss } from "../lib/story-bosses.ts";
import { exchangeFragments as runExchange, type ExchangeOfferId } from "../lib/fragment-exchange.ts";
import { findMission, missionRewards, type MissionRewards } from "../lib/combat.ts";
import { canPrestige, prestigeExpBonusPct, sealsForPrestige } from "../lib/prestige.ts";
import {
  AFFINITY_PER_EVOLUTION,
  AFFINITY_PER_MINI_GAME,
  AFFINITY_PER_MISSION,
  NINJA_EXP_PER_MISSION,
  addAffinityPoints,
  awakenNinja as awakenNinjaState,
  awakeningsOf,
  evolveNinja as evolveNinjaState,
  gainNinjaExp,
  gradeOf,
  trainTeamNinjas,
  unlockTalent as unlockTalentState,
  type EvolutionEvent,
} from "../lib/ninja-progression.ts";
import {
  bossDamagePerVictory,
  claimGuildBoss,
  guildBossFor,
  rollGuildBoss,
} from "../lib/guild-boss.ts";
import {
  canClaimStreak,
  claimStreak,
  rollStreak,
  streakRewardFor,
  type StreakReward,
} from "../lib/streak.ts";
import {
  activeEventFor,
  claimEventQuest,
  eventObjectiveRewards,
  eventSsrBonus,
  rollEventQuest,
  specialEventActive,
} from "../lib/events.ts";
import {
  miniGameReward,
  updateBestScore,
  type MiniGameId,
} from "../lib/mini-games.ts";
import {
  CONTRIBUTION_PER_MINI_GAME,
  CONTRIBUTION_PER_QUEST,
  joinGuild,
  addContribution,
  SAMPLE_GUILDS,
  type GuildMembership,
} from "../lib/guilds.ts";
import {
  activateVip,
  deactivateVip,
  isVipActive,
  openVipChest,
  vipChestAvailable,
  vipChestContents,
  vipIdleMultiplier,
} from "../lib/payments.ts";

const AUTOSAVE_INTERVAL_MS = 10_000;
const TICK_INTERVAL_MS = 1_000;

/** Bonus d'expérience total : Éveil du Kage + Sceaux de Sagacité gravés. */
function expBonusPct(save: FullSave): number {
  return prestigeExpBonusPct(save.prestige.seals) + craftExpBonusPct(save.craft);
}

export interface UseGameProgress {
  save: FullSave;
  /** Effets agrégés des bâtiments. */
  effects: ReturnType<typeof computeBuildingEffects>;
  actions: {
    addExp: (amount: number) => void;
    addRyo: (amount: number) => void;
    pull: () => GachaResult | null;
    pullMulti: () => GachaMultiResult | null;
    pullBanner: () => GachaResult | null;
    pullMultiBanner: () => GachaMultiResult | null;
    setPseudo: (pseudo: string) => void;
    startQuestById: (questId: string) => void;
    claimQuestById: (questId: string) => boolean;
    /** Scénario à chapitres : démarre la quête de scénario courante. */
    startStoryQuest: (questId: string) => void;
    /** Scénario à chapitres : réclame une quête de scénario terminée. */
    claimStoryQuest: (questId: string) => { exp: number; ryo: number; fragments: number } | null;
    /** Artisanat de sceaux : grave un sceau mineur permanent. */
    craftSeal: (sealId: string) => { ok: boolean; message: string };
    claimDailyById: (questId: string) => { exp: number; ryo: number; fragments: number } | null;
    claimAchievementById: (id: string) => { exp: number; ryo: number; fragments: number } | null;
    claimCodexById: (id: string) => { exp: number; ryo: number; fragments: number } | null;
    claimGuildQuest: () => { exp: number; ryo: number; fragments: number; contribution: number } | null;
    claimEventQuest: () => { exp: number; ryo: number; fragments: number } | null;
    /** Boutique d'échange de fragments : bourse, coffre ou Ferveur du dojo. */
    exchangeFragments: (offerId: ExchangeOfferId) => { ok: boolean; message: string };
    dismissConvergenceNotice: () => void;
    claimGuildBoss: () => { exp: number; ryo: number; fragments: number; contribution: number } | null;
    unlockTalent: (ninjaId: string, talentId: string) => boolean;
    trainTeam: (sessions: number) => boolean;
    claimStreak: () => StreakReward | null;
    recordVictory: () => void;
    recordMiniGame: () => void;
    upgradeBuilding: (buildingId: BuildingId) => boolean;
    investBuildingExp: (buildingId: BuildingId, amount: number) => void;
    buyEquipment: (itemId: string) => boolean;
    sellEquipment: (itemId: string) => boolean;
    dismantleEquipment: (itemId: string) => number | null;
    enhanceEquipment: (itemId: string) => boolean;
    equipEquipment: (itemId: string) => void;
    unequipEquipment: (slot: Slot) => void;
    setTeamOrder: (ids: string[]) => void;
    evolveNinjaById: (ninjaId: string) => boolean;
    awakenNinjaById: (ninjaId: string) => boolean;
    setProfile: (patch: { avatar?: string; color?: string; titleId?: string | null }) => void;
    finishMiniGame: (
      gameId: MiniGameId,
      score: number,
      secondary?: number
    ) => { exp: number; ryo: number; isRecord: boolean } | null;
    openChest: () => boolean;
    completeMission: (missionId: string) => MissionRewards | null;
    setVip: (active: boolean) => void;
    joinGuildById: (guildId: string) => boolean;
    leaveCurrentGuild: () => void;
    reset: () => void;
    /** Éveil du Kage : retour au niveau 1 contre des sceaux permanents. */
    doPrestige: () => boolean;
    /** Code de transfert de la sauvegarde courante (copier-coller). */
    exportSave: () => string;
    /** Remplace la sauvegarde courante par celle du code ; rejet explicite. */
    importSave: (code: string) => { ok: boolean; error?: string };
    importSaveText: (json: string) => { ok: boolean; error?: string };
  };
  /** Dernière invocation simple, pour l'animation d'apparition. */
  lastPull: GachaResult | null;
  /** Dernière invocation multiple, pour la bannière de résultats. */
  lastMultiPull: GachaMultiResult | null;
  /** Dernière évolution ou éveil, pour le bandeau animé. */
  lastEvolution: EvolutionEvent | null;
  /** Gain hors-ligne appliqué au montage, pour le bandeau d'accueil. */
  idleReport: { exp: number; ryo: number; hours: number } | null;
  /** Annonce de l'ouverture de la Convergence du Dernier Jour, pour la bannière. */
  convergenceNotice: string | null;
}

export function useGameProgress(): UseGameProgress {
  const [save, setSave] = useState<FullSave>(() => load());
  const [lastPull, setLastPull] = useState<GachaResult | null>(null);
  const [lastMultiPull, setLastMultiPull] = useState<GachaMultiResult | null>(null);
  const [lastEvolution, setLastEvolution] = useState<EvolutionEvent | null>(null);
  const [idleReport, setIdleReport] = useState<UseGameProgress["idleReport"]>(null);
  const [convergenceNotice, setConvergenceNotice] = useState<string | null>(null);
  const convergenceOpenRef = useRef(false);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Gains hors-ligne appliqués une seule fois au montage.
  useEffect(() => {
    const now = Date.now();
    const current = load(now);
    const effects = computeBuildingEffects(current.buildings.levels);
    const rates = {
      expPerHour: baseIdleRates(current.player).expPerHour * effects.idleExpMultiplier * vipIdleMultiplier(current.vip),
      ryoPerHour:
        baseIdleRates(current.player).ryoPerHour *
        effects.idleRyoMultiplier *
        vipIdleMultiplier(current.vip) *
        craftRyoMultiplier(current.craft),
    };
    const gains = computeIdleGains(current.player, rates, now, activeEventFor(now).bonuses);
    if (gains.exp > 0 || gains.ryo > 0) {
      const withExp = gainExp({ ...current.player, lastSeenAt: now }, gains.exp, expBonusPct(current)).state;
      const withRyo = addRyo(withExp, gains.ryo);
      // Compteur de quête « exp cumulée ».
      const { quests } = recordQuestEvent(current.quests, "exp_cumule", gains.exp);
      const dailies = rollDailies(current.dailies, quests.counters, now);
      const achievements = evaluateAchievements(
        {
          player: withRyo,
          counters: quests.counters,
          missionsCleared: current.missions.cleared.length,
          miniGames: current.miniGames,
          guild: current.guild,
          vipActive: isVipActive(current.vip),
          eventHistory: current.eventHistory,
        },
        current.achievements
      );
      const next = {
        ...current,
        player: { ...withRyo },
        quests,
        dailies,
        achievements,
        guildQuest: rollGuildQuest(current.guildQuest, current.guild, now),
        guildBoss: rollGuildBoss(current.guildBoss, now),
        streak: rollStreak(current.streak, now),
      };
      setSave(next);
      persist(next);
      setIdleReport({
        exp: gains.exp,
        ryo: gains.ryo,
        hours: Math.floor(gains.creditedMs / 3_600_000),
      });
    } else {
      setSave({
        ...current,
        player: { ...current.player, lastSeenAt: now },
        dailies: rollDailies(current.dailies, current.quests.counters, now),
        achievements: evaluateAchievements(
          {
            player: current.player,
            counters: current.quests.counters,
            missionsCleared: current.missions.cleared.length,
            miniGames: current.miniGames,
            guild: current.guild,
            vipActive: isVipActive(current.vip),
            eventHistory: current.eventHistory,
          },
          current.achievements
        ),
        guildQuest: rollGuildQuest(current.guildQuest, current.guild, now),
        guildBoss: rollGuildBoss(current.guildBoss, now),
        streak: rollStreak(current.streak, now),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Annonce de l'ouverture de la Convergence du Dernier Jour (bascule pendant la session).
  useEffect(() => {
    convergenceOpenRef.current = specialEventActive();
    const id = setInterval(() => {
      const open = specialEventActive();
      if (open && !convergenceOpenRef.current) {
        setConvergenceNotice(
          "La Convergence du Dernier Jour s'ouvre : bonus d'événement amplifiés jusqu'à la fin du mois !"
        );
      }
      convergenceOpenRef.current = open;
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  // Tick : crédite les gains en ligne et met à jour lastSeenAt.
  useEffect(() => {
    const id = setInterval(() => {
      setSave((s) => {
        const effects = computeBuildingEffects(s.buildings.levels);
        const rates = {
          expPerHour: baseIdleRates(s.player).expPerHour * effects.idleExpMultiplier * vipIdleMultiplier(s.vip),
          ryoPerHour:
            baseIdleRates(s.player).ryoPerHour *
            effects.idleRyoMultiplier *
            vipIdleMultiplier(s.vip) *
            craftRyoMultiplier(s.craft),
        };
        const gains = computeIdleGains(s.player, rates, Date.now(), activeEventFor().bonuses);
        const leveled = gainExp(s.player, gains.exp, expBonusPct(s)).state;
        const player = addRyo({ ...leveled, lastSeenAt: Date.now() }, gains.ryo);
        const { quests } = recordQuestEvent(s.quests, "exp_cumule", gains.exp);
        const dailies = rollDailies(s.dailies, quests.counters);
        const achievements = evaluateAchievements(
          {
            player,
            counters: quests.counters,
            missionsCleared: s.missions.cleared.length,
            miniGames: s.miniGames,
            guild: s.guild,
            vipActive: isVipActive(s.vip),
            eventHistory: s.eventHistory,
          },
          s.achievements
        );
        return {
          ...s,
          player,
          quests,
          dailies,
          achievements,
          guildQuest: rollGuildQuest(s.guildQuest, s.guild),
          guildBoss: rollGuildBoss(s.guildBoss),
          streak: rollStreak(s.streak),
        };
      });
    }, TICK_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  // Sauvegarde automatique périodique.
  useEffect(() => {
    const id = setInterval(() => persist(saveRef.current), AUTOSAVE_INTERVAL_MS);
    const onLeave = () => persist(saveRef.current);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      clearInterval(id);
      window.removeEventListener("beforeunload", onLeave);
      persist(saveRef.current);
    };
  }, []);

  const effects = useMemo(() => computeBuildingEffects(save.buildings.levels), [save.buildings.levels]);

  const actions = useMemo<UseGameProgress["actions"]>(
    () => ({
      addExp: (amount) =>
        setSave((s) => {
          const { state: player, levelsGained } = gainExp(s.player, amount, expBonusPct(s));
          const { quests } = recordQuestEvent(s.quests, "exp_cumule", amount);
          void levelsGained;
          return { ...s, player, quests };
        }),
      addRyo: (amount) => setSave((s) => ({ ...s, player: addRyo(s.player, amount) })),
      pull: () => {
        let result: GachaResult | null = null;
        setSave((s) => {
          try {
            const g = pullGacha(s.player, Math.random, false, eventSsrBonus(activeEventFor()));
            result = g;
            const { quests } = recordQuestEvent(s.quests, "invocations", 1);
            return { ...s, player: g.state, quests };
          } catch {
            return s;
          }
        });
        if (result) setLastPull(result);
        return result;
      },
      pullMulti: () => {
        let result: GachaMultiResult | null = null;
        setSave((s) => {
          try {
            const g = pullMultiGacha(s.player, GACHA.MULTI_PULL_SIZE, Math.random, false, eventSsrBonus(activeEventFor()));
            result = g;
            const { quests } = recordQuestEvent(s.quests, "invocations", GACHA.MULTI_PULL_SIZE);
            return { ...s, player: g.state, quests };
          } catch {
            return s;
          }
        });
        if (result) setLastMultiPull(result);
        return result;
      },
      pullBanner: () => {
        let result: GachaResult | null = null;
        setSave((s) => {
          try {
            const g = pullGacha(s.player, Math.random, true, eventSsrBonus(activeEventFor()));
            result = g;
            const { quests } = recordQuestEvent(s.quests, "invocations", 1);
            return { ...s, player: g.state, quests };
          } catch {
            return s;
          }
        });
        if (result) setLastPull(result);
        return result;
      },
      pullMultiBanner: () => {
        let result: GachaMultiResult | null = null;
        setSave((s) => {
          try {
            const g = pullMultiGacha(s.player, GACHA.MULTI_PULL_SIZE, Math.random, true, eventSsrBonus(activeEventFor()));
            result = g;
            const { quests } = recordQuestEvent(s.quests, "invocations", GACHA.MULTI_PULL_SIZE);
            return { ...s, player: g.state, quests };
          } catch {
            return s;
          }
        });
        if (result) setLastMultiPull(result);
        return result;
      },
      setPseudo: (pseudo) =>
        setSave((s) => ({
          ...s,
          player: { ...s.player, pseudo: pseudo.trim().slice(0, 24) || s.player.pseudo },
        })),
      startQuestById: (questId) =>
        setSave((s) => {
          const quest = findQuest(questId);
          return { ...s, quests: startQuest(quest, s.quests) };
        }),
      claimQuestById: (questId) => {
        let claimed = false;
        setSave((s) => {
          try {
            const quest = findQuest(questId);
            const reward = claimQuest(quest, s.quests, effects.questRewardMultiplier);
            const { state: player } = gainExp(s.player, reward.exp, expBonusPct(s));
            const withRyo = addRyo(player, reward.ryo);
            const withFragments = addFragments(withRyo, reward.fragments);
            let next = { ...s, player: withFragments, quests: reward.quests };
            if (reward.itemId) {
              next = {
                ...next,
                equipment: { ...next.equipment, owned: [...new Set([...next.equipment.owned, reward.itemId])] },
              };
            }
            // L'exp de récompense compte pour l'objectif des quêtes.
            const { quests } = recordQuestEvent(next.quests, "exp_cumule", reward.exp);
            const guild: GuildMembership | null = s.guild
              ? addContribution(s.guild, CONTRIBUTION_PER_QUEST)
              : null;
            claimed = true;
            return { ...next, quests, guild };
          } catch {
            return s;
          }
        });
        return claimed;
      },
      startStoryQuest: (questId) =>
        setSave((s) => ({ ...s, story: beginStory(questId, s.story, s.quests.counters) })),
      claimStoryQuest: (questId) => {
        let rewards: { exp: number; ryo: number; fragments: number } | null = null;
        setSave((s) => {
          try {
            const quest = findStoryQuest(questId);
            const result = claimStory(quest, s.story, s.quests.counters);
            const { state: leveled } = gainExp(s.player, result.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, result.ryo);
            const fragments = result.fragments + result.chapterBonusFragments;
            const player = addFragments(withRyo, fragments);
            // L'exp de récompense compte pour l'objectif des quêtes.
            const { quests } = recordQuestEvent(s.quests, "exp_cumule", result.exp);
            const guild: GuildMembership | null = s.guild
              ? addContribution(s.guild, CONTRIBUTION_PER_QUEST)
              : null;
            rewards = { exp: result.exp, ryo: result.ryo, fragments };
            return { ...s, player, quests, guild, story: result.story };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      craftSeal: (sealId) => {
        let ok = false;
        let message = "";
        setSave((s) => {
          try {
            const seal = findCraftSeal(sealId);
            const result = runCraft(seal.id, {
              ryo: s.player.ryo,
              fragments: s.player.fragments,
              prestigeCount: s.prestige.count,
              crafted: craftedOf(s.craft, seal.id),
            });
            if (!result.ok) {
              message = result.error;
              return s;
            }
            ok = true;
            message = `${seal.name} gravé : ${result.total}/${seal.max} (${seal.effect}).`;
            const player = addFragments(addRyo(s.player, -result.cost.ryo), -result.cost.fragments);
            return { ...s, player, craft: { seals: { ...s.craft.seals, [seal.id]: result.total } } };
          } catch {
            message = "Sceau inconnu.";
            return s;
          }
        });
        return { ok, message };
      },
      claimDailyById: (questId) => {
        let rewards: { exp: number; ryo: number; fragments: number } | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            const dailies = rollDailies(s.dailies, s.quests.counters, now);
            const quest = dailyQuestsFor(now).find((q) => q.id === questId);
            if (!quest) return s;
            const nextDailies = claimDaily(quest, dailies, s.quests.counters, now);
            const { state: leveled } = gainExp(s.player, quest.rewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, quest.rewards.ryo);
            const player = addFragments(withRyo, quest.rewards.fragments);
            rewards = quest.rewards;
            return { ...s, player, dailies: nextDailies };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      claimAchievementById: (id) => {
        let rewards: { exp: number; ryo: number; fragments: number } | null = null;
        setSave((s) => {
          try {
            const a = ACHIEVEMENTS.find((x) => x.id === id);
            if (!a) return s;
            const achievements = claimAchievement(s.achievements, id);
            const { state: leveled } = gainExp(s.player, a.rewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, a.rewards.ryo);
            const player = addFragments(withRyo, a.rewards.fragments);
            rewards = a.rewards;
            return { ...s, player, achievements };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      claimCodexById: (id) => {
        let rewards: { exp: number; ryo: number; fragments: number } | null = null;
        setSave((s) => {
          try {
            const m = CODEX_MILESTONES.find((x) => x.id === id);
            if (!m) return s;
            const ctx: CodexContext = {
              ownedIds: s.player.ninjas,
              grades: Object.fromEntries(s.player.ninjas.map((n) => [n, gradeOf(s.player, n)])),
            };
            const codex = claimCodex(s.codex, ctx, id);
            const { state: leveled } = gainExp(s.player, m.rewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, m.rewards.ryo);
            const player = addFragments(withRyo, m.rewards.fragments);
            rewards = m.rewards;
            return { ...s, player, codex };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      claimGuildQuest: () => {
        let rewards: { exp: number; ryo: number; fragments: number; contribution: number } | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            const gq = rollGuildQuest(s.guildQuest, s.guild, now);
            const quest = guildQuestFor(now);
            const guildQuest = claimGuildQuest(quest, gq, s.guild, now);
            const { state: leveled } = gainExp(s.player, quest.rewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, quest.rewards.ryo);
            const player = addFragments(withRyo, quest.rewards.fragments);
            const guild = s.guild ? addContribution(s.guild, quest.rewards.contribution) : s.guild;
            rewards = quest.rewards;
            return { ...s, player, guild, guildQuest };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      exchangeFragments: (offerId) => {
        let ok = false;
        let message = "";
        setSave((s) => {
          const result = runExchange(offerId, {
            fragments: s.player.fragments,
            level: s.player.level,
            seals: s.prestige.seals,
            owned: s.equipment.owned,
            expEndsAt: s.boosters.expEndsAt,
            now: Date.now(),
          });
          if (!result.ok) {
            message = result.error;
            return s;
          }
          ok = true;
          const player = addFragments(s.player, -result.cost);
          if (result.kind === "bourse") {
            message = `Bourse du marchand : +${result.ryo} ryō en poche.`;
            return { ...s, player: addRyo(player, result.ryo) };
          }
          if (result.kind === "coffre") {
            const item = findItem(result.itemId);
            const equipment = {
              owned: [...s.equipment.owned, result.itemId],
              equipped: s.equipment.equipped,
              levels: { ...s.equipment.levels, [result.itemId]: 0 },
            };
            // Équipe automatiquement si l'emplacement est vide.
            if (equipment.equipped[item.slot] === null) {
              equipment.equipped = { ...equipment.equipped, [item.slot]: result.itemId };
            }
            message = `Coffre d'équipement : ${item.name} obtenu.`;
            return { ...s, player, equipment };
          }
          message = "Ferveur du dojo : expérience des missions doublée pendant 2 heures.";
          return { ...s, player, boosters: { expEndsAt: result.expEndsAt } };
        });
        return { ok, message };
      },
      claimEventQuest: () => {
        let rewards: { exp: number; ryo: number; fragments: number } | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            const eq = rollEventQuest(s.eventQuest, s.quests.counters.victoires, now);
            const event = activeEventFor(now);
            const eventQuest = claimEventQuest(event, eq, s.quests.counters.victoires, now);
            const objectiveRewards = eventObjectiveRewards(event.objective, s.player.level);
            const { state: leveled } = gainExp(s.player, objectiveRewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, objectiveRewards.ryo);
            const player = addFragments(withRyo, objectiveRewards.fragments);
            // Compteurs de succès : objectifs réclamés, et convergences le cas échéant.
            const withObjective = recordQuestEvent(s.quests, "objectifs_evenement", 1);
            const quests = specialEventActive(now)
              ? recordQuestEvent(withObjective.quests, "convergences", 1).quests
              : withObjective.quests;
            const achievements = evaluateAchievements(
              {
                player,
                counters: quests.counters,
                missionsCleared: s.missions.cleared.length,
                miniGames: s.miniGames,
                guild: s.guild,
                vipActive: isVipActive(s.vip),
                eventHistory: s.eventHistory,
              },
              s.achievements
            );
            const eventHistory = {
              ...s.eventHistory,
              [event.id]: (s.eventHistory[event.id] ?? 0) + 1,
            };
            const weekKey = weekKeyOf(now);
            const eventClaimsByWeek = {
              ...s.eventClaimsByWeek,
              [weekKey]: (s.eventClaimsByWeek[weekKey] ?? 0) + 1,
            };
            rewards = objectiveRewards;
            const chronicle = pushChronicle(s.chronicle, {
              at: now,
              kind: specialEventActive(now) ? "convergence" : "evenement",
              text: `Objectif réclamé : ${event.name}.`,
            });
            return { ...s, player, quests, achievements, eventQuest, eventHistory, eventClaimsByWeek, chronicle };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      dismissConvergenceNotice: () => {
        setConvergenceNotice(null);
      },
      claimGuildBoss: () => {
        let rewards: { exp: number; ryo: number; fragments: number; contribution: number } | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            const boss = rollGuildBoss(s.guildBoss, now);
            const def = guildBossFor(now);
            const guildBoss = claimGuildBoss(boss, s.guild, now);
            const { state: leveled } = gainExp(s.player, def.rewards.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, def.rewards.ryo);
            const player = addFragments(withRyo, def.rewards.fragments);
            const guild = s.guild ? addContribution(s.guild, def.rewards.contribution) : s.guild;
            rewards = def.rewards;
            return { ...s, player, guild, guildBoss };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      unlockTalent: (ninjaId, talentId) => {
        let ok = false;
        setSave((s) => {
          try {
            const player = unlockTalentState(s.player, ninjaId, talentId);
            ok = true;
            return { ...s, player };
          } catch {
            return s;
          }
        });
        return ok;
      },
      trainTeam: (sessions) => {
        let ok = false;
        setSave((s) => {
          try {
            const player = trainTeamNinjas(s.player, sessions);
            ok = true;
            return { ...s, player };
          } catch {
            return s;
          }
        });
        return ok;
      },
      claimStreak: () => {
        let reward: StreakReward | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            const streak = rollStreak(s.streak, now);
            if (!canClaimStreak(streak, now)) return s;
            const next = claimStreak(streak, now);
            const r = streakRewardFor(streak.count);
            const { state: leveled } = gainExp(s.player, r.exp, expBonusPct(s));
            const player = addFragments(addRyo(leveled, r.ryo), r.fragments);
            reward = r;
            return { ...s, player, streak: next };
          } catch {
            return s;
          }
        });
        return reward;
      },
      recordVictory: () =>
        setSave((s) => {
          const { quests } = recordQuestEvent(s.quests, "victoires", 1);
          return { ...s, quests };
        }),
      recordMiniGame: () =>
        setSave((s) => {
          const { quests } = recordQuestEvent(s.quests, "mini_jeux", 1);
          return { ...s, quests };
        }),
      upgradeBuilding: (buildingId) => {
        let ok = false;
        setSave((s) => {
          const building = findBuilding(buildingId);
          const currentLevel = s.buildings.levels[buildingId] ?? 0;
          const objective = buildingObjective(building, currentLevel, s.buildings.expInvested[buildingId] ?? 0);
          if (objective.targetLevel === null || objective.cost === null || objective.expObjective === null) return s;
          if (s.player.ryo < objective.cost) return s;
          if ((s.buildings.expInvested[buildingId] ?? 0) < objective.expObjective) return s;
          ok = true;
          return {
            ...s,
            player: addRyo(s.player, -objective.cost),
            buildings: {
              levels: { ...s.buildings.levels, [buildingId]: objective.targetLevel },
              expInvested: { ...s.buildings.expInvested, [buildingId]: 0 },
            },
          };
        });
        return ok;
      },
      investBuildingExp: (buildingId, amount) =>
        setSave((s) => {
          const invested = s.buildings.expInvested[buildingId] ?? 0;
          return {
            ...s,
            buildings: {
              ...s.buildings,
              expInvested: { ...s.buildings.expInvested, [buildingId]: invested + Math.max(0, amount) },
            },
          };
        }),
      buyEquipment: (itemId) => {
        let ok = false;
        setSave((s) => {
          try {
            const r = buyItem(s.player, s.equipment, itemId);
            ok = true;
            return { ...s, player: r.player, equipment: r.equipment };
          } catch {
            return s;
          }
        });
        return ok;
      },
      sellEquipment: (itemId) => {
        let ok = false;
        setSave((s) => {
          try {
            const r = sellItem(s.player, s.equipment, itemId);
            ok = true;
            return { ...s, player: r.player, equipment: r.equipment };
          } catch {
            return s;
          }
        });
        return ok;
      },
      dismantleEquipment: (itemId) => {
        let gained: number | null = null;
        setSave((s) => {
          try {
            const r = dismantleItem(s.player, s.equipment, itemId);
            gained = r.gained;
            return { ...s, player: r.player, equipment: r.equipment };
          } catch {
            return s;
          }
        });
        return gained;
      },
      enhanceEquipment: (itemId) => {
        let ok = false;
        setSave((s) => {
          try {
            const r = enhanceItem(s.player, s.equipment, itemId);
            ok = true;
            return { ...s, player: r.player, equipment: r.equipment };
          } catch {
            return s;
          }
        });
        return ok;
      },
      equipEquipment: (itemId) =>
        setSave((s) => {
          try {
            return { ...s, equipment: equipItem(s.equipment, itemId) };
          } catch {
            return s;
          }
        }),
      unequipEquipment: (slot) =>
        setSave((s) => ({ ...s, equipment: unequipSlot(s.equipment, slot) })),
      setTeamOrder: (ids) =>
        setSave((s) => ({ ...s, player: setTeamState(s.player, ids) })),
      evolveNinjaById: (ninjaId) => {
        let event: EvolutionEvent | null = null;
        setSave((s) => {
          try {
            const player = evolveNinjaState(s.player, ninjaId);
            event = {
              ninjaId,
              kind: "evolution",
              grade: gradeOf(player, ninjaId),
              awakenings: awakeningsOf(player, ninjaId),
              affinityGained: AFFINITY_PER_EVOLUTION,
            };
            return { ...s, player };
          } catch {
            return s;
          }
        });
        if (event) setLastEvolution(event);
        return event !== null;
      },
      awakenNinjaById: (ninjaId) => {
        let event: EvolutionEvent | null = null;
        setSave((s) => {
          try {
            const player = awakenNinjaState(s.player, ninjaId);
            event = {
              ninjaId,
              kind: "eveil",
              grade: gradeOf(player, ninjaId),
              awakenings: awakeningsOf(player, ninjaId),
              affinityGained: AFFINITY_PER_EVOLUTION,
            };
            return { ...s, player };
          } catch {
            return s;
          }
        });
        if (event) setLastEvolution(event);
        return event !== null;
      },
      setProfile: (patch) =>
        setSave((s) => {
          const titleOk =
            patch.titleId === undefined ||
            patch.titleId === null ||
            findTitle(patch.titleId);
          if (!titleOk) return s;
          const titleLevelOk =
            !patch.titleId ||
            (findTitle(patch.titleId)?.minLevel ?? 0) <= s.player.level;
          if (!titleLevelOk) return s;
          return {
            ...s,
            profile: {
              avatar: patch.avatar ?? s.profile.avatar,
              color: patch.color ?? s.profile.color,
              titleId: patch.titleId !== undefined ? patch.titleId : s.profile.titleId,
            },
          };
        }),
      finishMiniGame: (gameId, score, secondary = 0) => {
        let result: { exp: number; ryo: number; isRecord: boolean } | null = null;
        setSave((s) => {
          const reward = miniGameReward(s.player, gameId, score, secondary);
          const { best, isRecord } = updateBestScore(s.miniGames, gameId, score);
          if (reward.exp > 0) {
            const { state: leveled } = gainExp(s.player, reward.exp, expBonusPct(s));
            const withRyo = addRyo(leveled, reward.ryo);
            const leadId = withRyo.team[0];
            const player = leadId
              ? addAffinityPoints(withRyo, leadId, AFFINITY_PER_MINI_GAME)
              : withRyo;
            const { quests } = recordQuestEvent(s.quests, "mini_jeux", 1);
            const guild: GuildMembership | null = s.guild
              ? addContribution(s.guild, CONTRIBUTION_PER_MINI_GAME)
              : null;
            result = { exp: reward.exp, ryo: reward.ryo, isRecord };
            return { ...s, player, quests, guild, miniGames: best };
          }
          result = { exp: 0, ryo: reward.ryo, isRecord };
          return {
            ...s,
            player: addRyo(s.player, reward.ryo),
            miniGames: best,
          };
        });
        return result;
      },
      completeMission: (missionId) => {
        let rewards: MissionRewards | null = null;
        setSave((s) => {
          try {
            const now = Date.now();
            // Boss de fin de chapitre : combat jouable, vaincu une seule fois.
            const boss = findStoryBoss(missionId);
            if (boss) {
              if (bossAvailability(boss, s.story, s.player.level).status !== "available") return s;
              rewards = { ...boss.rewards, firstClear: true };
              const boosted = s.boosters.expEndsAt !== null && s.boosters.expEndsAt > now;
              const { state: bossPlayer } = gainExp(
                s.player,
                Math.floor(boss.rewards.exp * (boosted ? 2 : 1)),
                expBonusPct(s)
              );
              const bossWithRyo = addRyo(bossPlayer, Math.floor(boss.rewards.ryo * craftRyoMultiplier(s.craft)));
              const bossWithFragments = addFragments(
                bossWithRyo,
                Math.floor(boss.rewards.fragments * effects.missionFragmentsMultiplier * craftFragmentsMultiplier(s.craft))
              );
              const { quests } = recordQuestEvent(s.quests, "victoires", 1);
              const guild: GuildMembership | null = s.guild
                ? addContribution(s.guild, CONTRIBUTION_PER_QUEST)
                : null;
              const leadId = bossWithFragments.team[0];
              const bossWithAffinity = leadId
                ? addAffinityPoints(bossWithFragments, leadId, AFFINITY_PER_MISSION * 2)
                : bossWithFragments;
              let bossWithNinjaExp = bossWithAffinity;
              for (const id of bossWithNinjaExp.team) {
                bossWithNinjaExp = gainNinjaExp(bossWithNinjaExp, id, NINJA_EXP_PER_MISSION * 2).state;
              }
              const guildBoss = s.guild
                ? damageGuildBoss(s.guildBoss, bossDamagePerVictory(bossWithNinjaExp))
                : s.guildBoss;
              const chapter = chapterOfBoss(boss);
              const chronicle = pushChronicle(s.chronicle, {
                at: now,
                kind: "victoire",
                text: `Boss terrassé : ${boss.name} (${chapter.title}).`,
              });
              return {
                ...s,
                player: bossWithNinjaExp,
                quests,
                guild,
                guildBoss,
                chronicle,
                story: {
                  ...s.story,
                  bossesDefeated: [...s.story.bossesDefeated, boss.id],
                },
              };
            }
            const mission = findMission(missionId);
            const r = missionRewards(mission, s.missions.cleared, effects.questRewardMultiplier, activeEventFor().bonuses);
            rewards = r;
            // Ferveur du dojo : expérience des missions doublée pendant le booster.
            const boosted = s.boosters.expEndsAt !== null && s.boosters.expEndsAt > now;
            const { state: player } = gainExp(
              s.player,
              Math.floor(r.exp * (boosted ? 2 : 1)),
              expBonusPct(s)
            );
            const withRyo = addRyo(player, Math.floor(r.ryo * craftRyoMultiplier(s.craft)));
            const withFragments = addFragments(
              withRyo,
              Math.floor(r.fragments * effects.missionFragmentsMultiplier * craftFragmentsMultiplier(s.craft))
            );
            const { quests } = recordQuestEvent(s.quests, "victoires", 1);
            const guild: GuildMembership | null = s.guild
              ? addContribution(s.guild, CONTRIBUTION_PER_QUEST)
              : null;
            // Affinité du ninja de tête : doublée à la première victoire.
            const leadId = withFragments.team[0];
            const withAffinity = leadId
              ? addAffinityPoints(
                  withFragments,
                  leadId,
                  AFFINITY_PER_MISSION * (r.firstClear ? 2 : 1)
                )
              : withFragments;
            // Exp des ninjas du groupe actif (doublée à la première victoire).
            let withNinjaExp = withAffinity;
            const ninjaGain = NINJA_EXP_PER_MISSION * (r.firstClear ? 2 : 1);
            for (const id of withNinjaExp.team) {
              withNinjaExp = gainNinjaExp(withNinjaExp, id, ninjaGain).state;
            }
            // Boss de guilde : chaque victoire de membre inflige des dégâts.
            const guildBoss = s.guild
              ? damageGuildBoss(s.guildBoss, bossDamagePerVictory(withNinjaExp))
              : s.guildBoss;
            const chronicle = r.firstClear
              ? pushChronicle(s.chronicle, {
                  at: now,
                  kind: "victoire",
                  text: `Première victoire : ${mission.name} (rang ${mission.rank}).`,
                })
              : s.chronicle;
            return {
              ...s,
              player: withNinjaExp,
              quests,
              guild,
              guildBoss,
              chronicle,
              missions: {
                cleared: r.firstClear
                  ? [...new Set([...s.missions.cleared, missionId])]
                  : s.missions.cleared,
              },
            };
          } catch {
            return s;
          }
        });
        return rewards;
      },
      openChest: () => {
        let ok = false;
        setSave((s) => {
          if (!vipChestAvailable(s.vip)) return s;
          const vip = openVipChest(s.vip);
          const coins = vipChestContents().marketCoins;
          ok = true;
          return { ...s, vip, player: addRyo(s.player, coins) };
        });
        return ok;
      },
      setVip: (active) =>
        setSave((s) => ({
          ...s,
          vip: active ? activateVip(s.vip) : deactivateVip(s.vip),
        })),
      joinGuildById: (guildId) => {
        let ok = false;
        setSave((s) => {
          try {
            const membership = joinGuild(SAMPLE_GUILDS, guildId, s.player.pseudo);
            ok = true;
            return {
              ...s,
              guild: membership,
              guildQuest: {
                ...rollGuildQuest(s.guildQuest, membership, Date.now()),
                baseContribution: membership.contribution,
              },
            };
          } catch {
            return s;
          }
        });
        return ok;
      },
      leaveCurrentGuild: () => setSave((s) => ({ ...s, guild: null })),
      reset: () => {
        const fresh = deserialize(null);
        persist(fresh);
        setSave(fresh);
      },
      doPrestige: () => {
        let ok = false;
        setSave((s) => {
          if (!canPrestige(s.player, s.missions.cleared)) return s;
          ok = true;
          const gained = sealsForPrestige(s.missions.cleared);
          const chronicle = pushChronicle(s.chronicle, {
            at: Date.now(),
            kind: "eveil",
            text: `Éveil du Kage : +${gained} sceaux (éveil n°${s.prestige.count + 1}).`,
          });
          return {
            ...s,
            player: { ...s.player, level: 1, exp: 0 },
            prestige: {
              seals: s.prestige.seals + gained,
              count: s.prestige.count + 1,
            },
            chronicle,
          };
        });
        return ok;
      },
      exportSave: () => encodeSave(saveRef.current),
      importSave: (code) => {
        const decoded = decodeSave(code);
        if (!decoded.ok) {
          return { ok: false, error: decoded.error };
        }
        persist(decoded.save);
        setSave(decoded.save);
        return { ok: true };
      },
      importSaveText: (json) => {
        try {
          const parsed: unknown = JSON.parse(json);
          if (typeof parsed !== "object" || parsed === null) {
            return { ok: false, error: "Contenu de sauvegarde illisible." };
          }
          const save = deserialize(json);
          persist(save);
          setSave(save);
          return { ok: true };
        } catch {
          return { ok: false, error: "Contenu de sauvegarde illisible." };
        }
      },
    }),
    [effects.questRewardMultiplier]
  );

  return { save, effects, actions, lastPull, lastMultiPull, lastEvolution, idleReport, convergenceNotice };
}

export type { PlayerState, QuestProgressState };
export { findNinja };
