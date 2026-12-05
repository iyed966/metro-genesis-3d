import {
  BankLoan,
  CampaignPromise,
  ChirpMessage,
  CitizenSentiment,
  CityMetrics,
  GRID_SIZE,
  MANDATE_DAYS,
  MayorState,
  PoliciesState,
  TileData,
} from '../types/game';
import { formatMillions } from '../utils/format';

const FIRST_NAMES = [
  'Camille', 'Lucas', 'Léa', 'Nathan', 'Chloé', 'Hugo', 'Manon', 'Théo',
  'Inès', 'Enzo', 'Sarah', 'Antoine', 'Clara', 'Maxime', 'Julie', 'Romain',
];
const LAST_INITIALS = ['B.', 'D.', 'L.', 'M.', 'P.', 'R.', 'T.', 'V.'];
const OPPONENT_NAMES = [
  'Claire Delacroix',
  'Marc Vauclair',
  'Hélène Moreau-Val',
  'Sébastien Girard',
  'Nadia Benali',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeAuthor(role: string): { author: string; handle: string; role: string } {
  const fn = pick(FIRST_NAMES);
  const ln = pick(LAST_INITIALS);
  const tag = `${fn.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}_${Math.floor(10 + Math.random() * 89)}`;
  return {
    author: `${fn} ${ln}`,
    handle: `@${tag}`,
    role,
  };
}

export function generatePromiseChoices(metrics: CityMetrics, mandateNumber: number): CampaignPromise[] {
  const popTarget = Math.max(220, Math.round((metrics.population + 140 + mandateNumber * 80) / 50) * 50);
  const pollTarget = Math.max(8, Math.min(18, Math.round(Math.max(10, metrics.avgPollution - 4))));
  const crimeTarget = Math.max(10, Math.min(20, Math.round(Math.max(12, metrics.crimeIndex - 4))));
  const happyTarget = Math.min(92, Math.max(76, metrics.happiness + 8));

  const allPromises: CampaignPromise[] = [
    {
      id: `prom_pop_${mandateNumber}`,
      title: `Atteindre ${popTarget.toLocaleString('fr-FR')} habitants`,
      description: `Développer les tours résidentielles pour accueillir ${popTarget} citoyens avant la fin du mandat.`,
      type: 'population',
      targetValue: popTarget,
      currentValue: metrics.population,
      fulfilled: false,
    },
    {
      id: `prom_crime_${mandateNumber}`,
      title: `Criminalité sous ${crimeTarget}%`,
      description: `Déployer des commissariats et patrouilles ciblées pour contenir la criminalité sous ${crimeTarget}%.`,
      type: 'low_crime',
      targetValue: crimeTarget,
      currentValue: metrics.crimeIndex,
      fulfilled: false,
    },
    {
      id: `prom_poll_${mandateNumber}`,
      title: `Pollution sous ${pollTarget}%`,
      description: `Maintenir la pollution moyenne sous ${pollTarget}% grâce au solaire, aux parcs ou au réseau de bus.`,
      type: 'low_pollution',
      targetValue: pollTarget,
      currentValue: metrics.avgPollution,
      fulfilled: false,
    },
    {
      id: `prom_budget_${mandateNumber}`,
      title: 'Budget positif pendant 10 jours',
      description: 'Assurer un excédent budgétaire continu pendant 10 jours consécutifs.',
      type: 'positive_budget_days',
      targetValue: 10,
      currentValue: 0,
      fulfilled: false,
    },
    {
      id: `prom_happy_${mandateNumber}`,
      title: `Bonheur citoyen à ${happyTarget}%`,
      description: `Offrir des services exemplaires pour hisser le bonheur moyen à ${happyTarget}%.`,
      type: 'happiness',
      targetValue: happyTarget,
      currentValue: metrics.happiness,
      fulfilled: false,
    },
  ];
  return allPromises.slice(0, 3);
}

export function updateMayorState(
  mayor: MayorState,
  metrics: CityMetrics,
  policies: PoliciesState,
  dayChanged: boolean,
): { electionTriggered: boolean; promiseJustFulfilled: boolean } {
  let promiseJustFulfilled = false;

  const taxAvg = (policies.taxRes + policies.taxCom + policies.taxInd) / 3;
  const taxImpact = (9 - taxAvg) * 1.7;
  const unempImpact = -metrics.unemploymentRate * 0.48;
  const pollImpact = -Math.max(0, metrics.avgPollution - 12) * 0.58;
  const crimeImpact = -Math.max(0, metrics.crimeIndex - 15) * 0.55 - metrics.traffickingFoci * 2.2;
  const protestImpact = -metrics.activeProtests * 2.8;
  const secImpact = (metrics.avgSecurity - 50) * 0.16;
  const gangPactPenalty = policies.gangPact ? -18 : mayor.gangRetaliationTicks > 0 ? -8 : 0;
  const tourismBoost = metrics.tourismVisitors >= 200 && metrics.tourismAppeal >= 65 ? 4 : 0;
  const transitBoost = metrics.busLineCount > 0 ? 2 : 0;
  const promiseBonus = mayor.activePromise?.fulfilled ? 10 : 0;

  const targetApproval = Math.max(
    4,
    Math.min(
      99,
      Math.round(
        metrics.happiness * 0.66 +
          metrics.trafficFlow * 0.14 +
          13 +
          taxImpact +
          unempImpact +
          pollImpact +
          crimeImpact +
          protestImpact +
          secImpact +
          gangPactPenalty +
          tourismBoost +
          transitBoost +
          promiseBonus,
      ),
    ),
  );

  mayor.approval = Math.round(mayor.approval + (targetApproval - mayor.approval) * 0.25);

  if (dayChanged) {
    if (metrics.economy.netPerTick > 0) {
      mayor.positiveBudgetDaysStreak += 1;
    } else {
      mayor.positiveBudgetDaysStreak = 0;
    }

    if (!mayor.sandboxMode && !mayor.pendingElection) {
      mayor.daysRemaining = Math.max(0, mayor.daysRemaining - 1);
    }
  }

  if (mayor.activePromise) {
    const p = mayor.activePromise;
    const wasFulfilled = p.fulfilled;
    if (p.type === 'population') {
      p.currentValue = metrics.population;
      if (metrics.population >= p.targetValue) p.fulfilled = true;
    } else if (p.type === 'low_pollution') {
      p.currentValue = metrics.avgPollution;
      if (metrics.avgPollution <= p.targetValue) p.fulfilled = true;
    } else if (p.type === 'low_crime') {
      p.currentValue = metrics.crimeIndex;
      if (metrics.crimeIndex <= p.targetValue) p.fulfilled = true;
    } else if (p.type === 'positive_budget_days') {
      p.currentValue = mayor.positiveBudgetDaysStreak;
      if (mayor.positiveBudgetDaysStreak >= p.targetValue) p.fulfilled = true;
    } else if (p.type === 'happiness') {
      p.currentValue = metrics.happiness;
      if (metrics.happiness >= p.targetValue) p.fulfilled = true;
    }
    if (!wasFulfilled && p.fulfilled) {
      promiseJustFulfilled = true;
      mayor.approval = Math.min(99, mayor.approval + 12);
    }
  }

  let electionTriggered = false;
  if (!mayor.sandboxMode && mayor.daysRemaining === 0 && !mayor.pendingElection) {
    const swing = Math.round((Math.random() - 0.5) * 8);
    const promiseBoost = mayor.activePromise?.fulfilled ? 6 : mayor.activePromise ? -5 : 0;
    const playerShare = Math.max(15, Math.min(89, Math.round(mayor.approval + promiseBoost + swing)));
    const opponentShare = 100 - playerShare;
    const won = playerShare > 50;
    const grantAwarded = won ? Number((28.0 + mayor.mandateNumber * 8.0).toFixed(1)) : 0;

    mayor.pendingElection = {
      mandateNumber: mayor.mandateNumber,
      playerShare,
      opponentShare,
      opponentName: OPPONENT_NAMES[(mayor.mandateNumber - 1) % OPPONENT_NAMES.length],
      won,
      promiseFulfilled: Boolean(mayor.activePromise?.fulfilled),
      grantAwarded,
    };
    electionTriggered = true;
  }

  return { electionTriggered, promiseJustFulfilled };
}

export const LOAN_CATALOG: Omit<BankLoan, 'remaining' | 'ticksLeft'>[] = [
  {
    id: 'loan_small',
    label: 'Prêt Développement Local',
    principal: 20.0,
    paymentPerTick: 0.25,
  },
  {
    id: 'loan_medium',
    label: 'Emprunt Infrastructures',
    principal: 45.0,
    paymentPerTick: 0.55,
  },
  {
    id: 'loan_large',
    label: 'Obligation Littoral',
    principal: 90.0,
    paymentPerTick: 1.05,
  },
];

export function startNextMandate(mayor: MayorState, metrics: CityMetrics): void {
  if (mayor.pendingElection?.won) {
    metrics.treasury = Number((metrics.treasury + mayor.pendingElection.grantAwarded).toFixed(2));
  }
  mayor.mandateNumber += 1;
  mayor.daysRemaining = MANDATE_DAYS;
  mayor.positiveBudgetDaysStreak = 0;
  mayor.pendingElection = null;
  mayor.activePromise = null;
  mayor.promiseChoices = generatePromiseChoices(metrics, mayor.mandateNumber);
}

interface CandidateChirp {
  role: string;
  text: string;
  hashtag: string;
  sentiment: CitizenSentiment;
}

/**
 * Intelligent Citizen Feed (~20s real-time interval, strict priority order, zero spam)
 */
export function generateContextualChirp(
  grid: TileData[][],
  metrics: CityMetrics,
  policies: PoliciesState,
  mayor: MayorState,
  lastTexts: string[],
): ChirpMessage | null {
  let policeCount = 0;
  let noPowerCount = 0;
  let noWaterCount = 0;
  let noRoadCount = 0;
  let wasteCount = 0;
  let depletedCount = 0;
  let skyscrapersCount = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.building === 'none') continue;
      if ((t.building === 'police' || t.building === 'police_hq') && t.active !== false) {
        policeCount++;
      }
      if (t.alerts.includes('power')) noPowerCount++;
      if (t.alerts.includes('water')) noWaterCount++;
      if (t.alerts.includes('road')) noRoadCount++;
      if (t.alerts.includes('waste')) wasteCount++;
      if (t.alerts.includes('depleted')) depletedCount++;
      if ((t.building === 'residential' || t.building === 'commercial') && t.level >= 5) {
        skyscrapersCount++;
      }
    }
  }

  let tierPool: CandidateChirp[] = [];

  // PRIORITY 1: Missing police OR crime > 25%
  if (policeCount === 0) {
    tierPool = [
      {
        role: 'Riverain inquiet',
        text: "🚨 Il n'y a aucun commissariat dans la ville ! L'insécurité inquiète tous les quartiers.",
        hashtag: '#PoliceUrgente',
        sentiment: 'angry',
      },
      {
        role: 'Commerçant',
        text: '🚨 Zéro présence policière dans nos rues : ouvrez un commissariat avant que la délinquance ne s’installe !',
        hashtag: '#SécuritéAbsente',
        sentiment: 'angry',
      },
    ];
  } else if (metrics.crimeIndex > 25) {
    tierPool = [
      {
        role: 'Habitante',
        text: `🚨 La criminalité atteint ${metrics.crimeIndex}% ! Renforcez les commissariats, affectez des patrouilles ou ouvrez un QG d'Intervention.`,
        hashtag: '#Insécurité',
        sentiment: 'angry',
      },
      {
        role: 'Commerçant',
        text: `🔫 Trop de cambriolages et de trafics (${metrics.crimeIndex}% de criminalité) ! Nos clients et les touristes fuient le littoral.`,
        hashtag: '#Criminalité',
        sentiment: 'angry',
      },
    ];
  }

  // PRIORITY 2: Active Secret Gang Pact or Retaliation
  if (tierPool.length === 0 && (policies.gangPact || mayor.gangRetaliationTicks > 0)) {
    if (policies.gangPact) {
      tierPool = [
        {
          role: 'Journaliste d’investigation',
          text: '🕶️ Scandale à l’Hôtel de Ville ! L’argent sale des gangs achète la paix des mafias pendant que les trafics explosent sur les quais.',
          hashtag: '#PacteSecret',
          sentiment: 'angry',
        },
        {
          role: 'Inspecteur découragé',
          text: '🚨 Nos mains sont liées par les accords occultes de la mairie : la police n’arrive plus à contenir les trafics ni les émeutes !',
          hashtag: '#Corruption',
          sentiment: 'angry',
        },
      ];
    } else {
      tierPool = [
        {
          role: 'Chef de quartier',
          text: '🔥 Les gangs exercent des représailles après la rupture du pacte ! Maintenez vos patrouilles et un QG d’Intervention pour reprendre la ville.',
          hashtag: '#Représailles',
          sentiment: 'warning',
        },
      ];
    }
  }

  // PRIORITY 3: Power or water outage
  if (tierPool.length === 0 && (noPowerCount > 0 || noWaterCount > 0)) {
    if (noPowerCount > 0) {
      tierPool.push({
        role: 'Habitant',
        text: `⚡ Panne d’électricité dans ${noPowerCount} bâtiment${noPowerCount > 1 ? 's' : ''} ! Construisez une centrale ou augmentez le budget énergie.`,
        hashtag: '#CoupureCourant',
        sentiment: 'angry',
      });
    }
    if (noWaterCount > 0) {
      tierPool.push({
        role: 'Mère de famille',
        text: `💧 Coupure d’eau potable (${noWaterCount} secteur${noWaterCount > 1 ? 's' : ''}) ! Placez un château d’eau près de la côte.`,
        hashtag: '#CriseEau',
        sentiment: 'angry',
      });
    }
  }

  // PRIORITY 4: Protests, taxes > 16%, traffic jams, road isolation, waste, pollution, unemployment
  if (tierPool.length === 0) {
    if (metrics.activeProtests > 0) {
      tierPool.push({
        role: 'Automobiliste bloqué',
        text: `✊ Des manifestations paralysent ${metrics.activeProtests} axe${metrics.activeProtests > 1 ? 's' : ''} ! Baissez les impôts ou réduisez le chômage.`,
        hashtag: '#BlocageUrbain',
        sentiment: 'angry',
      });
    }
    if (policies.taxRes > 16 || policies.taxCom > 16 || policies.taxInd > 16) {
      tierPool.push({
        role: 'Contribuable excédé',
        text: '💸 Impôts supérieurs à 16% : les ménages et les entreprises suffoquent ! La grogne fiscale monte vite.',
        hashtag: '#PressionFiscale',
        sentiment: 'angry',
      });
    }
    if (metrics.trafficFlow < 66 && metrics.population > 80) {
      tierPool.push({
        role: 'Navetteur pressé',
        text: `🚌 Gros bouchons sur les avenues (${metrics.trafficFlow}% fluidité) ! Posez des arrêts de bus pour fluidifier le trafic.`,
        hashtag: '#Embouteillages',
        sentiment: 'warning',
      });
    }
    if (noRoadCount > 0) {
      tierPool.push({
        role: 'Livreur',
        text: '🛣️ Certains édifices ne sont pas reliés à l’autoroute : tracez une route ou un pont pour les désenclaver.',
        hashtag: '#RéseauRoutier',
        sentiment: 'warning',
      });
    }
    if (wasteCount > 0) {
      tierPool.push({
        role: 'Riverain',
        text: '🗑️ Les ordures s’accumulent dans le quartier ! Une déchetterie supplémentaire devient indispensable.',
        hashtag: '#Déchets',
        sentiment: 'warning',
      });
    }
    if (metrics.avgPollution > 26) {
      tierPool.push({
        role: 'Médecin',
        text: `🌫️ L’air est trop pollué (${metrics.avgPollution}%) : le tourisme chute ! Passez au solaire et plantez des parcs panoramiques.`,
        hashtag: '#QualitéAir',
        sentiment: 'warning',
      });
    }
    if (depletedCount > 0) {
      tierPool.push({
        role: 'Chef de carrière',
        text: '⛏️ Un gisement métallique est épuisé ! Redéployez vos mines vers un autre filon.',
        hashtag: '#RessourcesFinies',
        sentiment: 'warning',
      });
    }
    if (metrics.unemploymentRate > 15 && metrics.population > 40) {
      tierPool.push({
        role: 'Jeune diplômé',
        text: `💼 Le chômage atteint ${metrics.unemploymentRate}% ! Développez commerces et usines pour éviter les manifestations.`,
        hashtag: '#Emploi',
        sentiment: 'warning',
      });
    }
  }

  // PRIORITY 5: Positive praises (Seaport, Airport, Bus lines, Tourism boom, Export boom, Skyscrapers)
  if (tierPool.length === 0) {
    if (metrics.airportCount > 0) {
      tierPool.push({
        role: 'Voyageuse ravie',
        text: `✈️ L'Aéroport International fait décoller la métropole ! Des milliers de touristes survolent le littoral (${metrics.tourismVisitors.toLocaleString('fr-FR')} visiteurs).`,
        hashtag: '#AéroportMétropole',
        sentiment: 'satisfied',
      });
    }
    if (metrics.seaportCount > 0) {
      tierPool.push({
        role: 'Capitaine maritime',
        text: `🚢 Les cargos entrent au Port Maritime ! Nos exportations bondissent à +${formatMillions(metrics.exportIncome * 48)}/jour.`,
        hashtag: '#PortMaritime',
        sentiment: 'satisfied',
      });
    }
    if (metrics.busLineCount > 0 && metrics.busPassengers > 0) {
      tierPool.push({
        role: 'Usagère du bus',
        text: `🚌 Quel confort ce réseau de bus (${metrics.busLineCount} ligne${metrics.busLineCount > 1 ? 's' : ''}, ${metrics.busPassengers} passagers) ! Les avenues respirent beaucoup mieux.`,
        hashtag: '#MobilitéDouce',
        sentiment: 'satisfied',
      });
    }
    if (metrics.tourismVisitors >= 220 && metrics.tourismAppeal >= 60) {
      tierPool.push({
        role: 'Guide touristique',
        text: `📸 Boom touristique sur la côte ! ${metrics.tourismVisitors.toLocaleString('fr-FR')} visiteurs admirent la baie (${formatMillions(metrics.economy.tourismIncome * 48)}/j).`,
        hashtag: '#LittoralTouristique',
        sentiment: 'satisfied',
      });
    }
    if (skyscrapersCount > 0) {
      tierPool.push({
        role: 'Architecte urbain',
        text: `🏙️ ${skyscrapersCount} gratte-ciel${skyscrapersCount > 1 ? 's' : ''} dominent déjà la baie ! La métropole attire talents et investissements.`,
        hashtag: '#Mégalopole',
        sentiment: 'satisfied',
      });
    }
    if (!mayor.sandboxMode && mayor.daysRemaining <= 6) {
      tierPool.push({
        role: 'Éditorialiste',
        text: `🗳️ Plus que ${mayor.daysRemaining} jours avant le scrutin municipal ! Votre cote d’approbation est de ${mayor.approval}%.`,
        hashtag: '#Élections',
        sentiment: mayor.approval >= 55 ? 'satisfied' : 'warning',
      });
    }
    if (tierPool.length === 0) {
      tierPool.push({
        role: 'Citoyenne',
        text: `🌊 Entre mer turquoise et sommets, ${metrics.population.toLocaleString('fr-FR')} habitants profitent d’une métropole apaisée !`,
        hashtag: '#LittoralEtMétropole',
        sentiment: 'satisfied',
      });
    }
  }

  const fresh = tierPool.filter((c) => !lastTexts.includes(c.text));
  const pool = fresh.length > 0 ? fresh : tierPool;
  const chosen = pick(pool);

  const profile = makeAuthor(chosen.role);
  const h = Math.floor(metrics.hour) % 24;
  const m = Math.floor((metrics.hour - Math.floor(metrics.hour)) * 60);

  return {
    id: `chirp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    author: profile.author,
    handle: profile.handle,
    role: profile.role,
    text: chosen.text,
    hashtag: chosen.hashtag,
    sentiment: chosen.sentiment,
    day: metrics.day,
    hourLabel: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}
