import {
  BankLoan,
  CampaignPromise,
  ChirpMessage,
  CitizenSentiment,
  CityMetrics,
  GRID_SIZE,
  MANDATE_DAYS,
  MayorState,
  NeighborCityState,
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
  neighbor?: NeighborCityState | null,
): ChirpMessage | null {
  let policeCount = 0;
  let noPowerCount = 0;
  let noWaterCount = 0;
  let noRoadCount = 0;
  let wasteCount = 0;
  let depletedCount = 0;
  let skyscrapersCount = 0;

  let seaportExpanded = false;
  let seaportCruiseReady = false;
  let airportExpanded = false;
  let airportModernized = false;
  let amusementCount = 0;
  let waterParkCount = 0;
  let skiCount = 0;

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let z = 0; z < GRID_SIZE; z++) {
      const t = grid[x][z];
      if (t.owner === 'neighbor' || t.building === 'none' || t.isAnchor === false) continue;
      if ((t.building === 'police' || t.building === 'police_hq') && t.active !== false) {
        policeCount++;
      }
      if (t.building === 'seaport') {
        if ((t.expansionTier ?? 1) >= 2) seaportExpanded = true;
        if (t.level >= 3) seaportCruiseReady = true;
      }
      if (t.building === 'airport') {
        if ((t.expansionTier ?? 1) >= 2) airportExpanded = true;
        if (t.level >= 2) airportModernized = true;
      }
      if (t.building === 'amusement_park' && t.active !== false) amusementCount++;
      if (t.building === 'water_park' && t.active !== false) waterParkCount++;
      if (t.building === 'ski_resort' && t.active !== false) skiCount++;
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

  // PRIORITY 0: Active border war, neighbor sabotage/spies/ultimatum, or blockade
  if (neighbor && neighbor.stance === 'war') {
    tierPool = [
      {
        role: 'Correspondant de presse',
        text: `⚔️ Assaut blindé en cours à la frontière de ${neighbor.name} ! Les habitants observent les échanges de tirs au poste douanier.`,
        hashtag: '#CriseFrontalière',
        sentiment: 'angry',
      },
    ];
  } else if (neighbor && neighbor.ultimatumPending) {
    tierPool = [
      {
        role: 'Analyste politique',
        text: `⚠️ ${neighbor.name} exige un tribut de ${formatMillions(neighbor.ultimatumPending.amount)} ! Ouvrez la Diplomatie pour payer, refuser ou riposter.`,
        hashtag: '#Ultimatum',
        sentiment: 'angry',
      },
    ];
  } else if (neighbor && (neighbor.sabotageTicks > 0 || neighbor.spyActiveTicks > 0)) {
    tierPool = [
      {
        role: 'Agent de sécurité',
        text:
          neighbor.sabotageTicks > 0
            ? `🚧 Sabotage ferroviaire et douanier attribué à ${neighbor.name} ! Lancez une riposte de contre-espionnage en Diplomatie.`
            : `🕵️ Des agents provocateurs de ${neighbor.name} sèment le trouble au Nord ! Déployez le contre-espionnage pour nettoyer le secteur.`,
        hashtag: '#GuerreHybride',
        sentiment: 'angry',
      },
    ];
  } else if (neighbor && neighbor.stance === 'blockade') {
    tierPool = [
      {
        role: 'Transporteur routier',
        text: `🚧 Blocus douanier avec ${neighbor.name} ! Les échanges frontaliers sont coupés tant que les relations restent tendues.`,
        hashtag: '#BlocusFrontalier',
        sentiment: 'warning',
      },
    ];
  }

  // PRIORITY 1: Missing police, active visible street crimes, OR crime > 25%
  if (tierPool.length === 0 && policeCount === 0) {
    tierPool = [
      {
        role: 'Riverain inquiet',
        text:
          metrics.crimeIncidentsCount > 0
            ? `🚨 Aucun commissariat en ville ! ${metrics.crimeIncidentsCount} délit${metrics.crimeIncidentsCount > 1 ? 's' : ''} actif${metrics.crimeIncidentsCount > 1 ? 's' : ''} dans les rues : les piétons contournent ces quartiers.`
            : "🚨 Il n'y a aucun commissariat dans la ville ! L'insécurité inquiète tous les quartiers.",
        hashtag: '#PoliceUrgente',
        sentiment: 'angry',
      },
      {
        role: 'Commerçant',
        text: '🚨 Zéro présence policière dans nos rues : ouvrez un commissariat avant que les cambriolages et le racket ne se généralisent !',
        hashtag: '#SécuritéAbsente',
        sentiment: 'angry',
      },
    ];
  } else if (metrics.crimeIncidentsCount > 0 || metrics.crimeIndex > 25) {
    tierPool = [
      {
        role: 'Habitante',
        text:
          metrics.crimeIncidentsCount > 0
            ? `🚨 ${metrics.crimeIncidentsCount} délit${metrics.crimeIncidentsCount > 1 ? 's' : ''} visible${metrics.crimeIncidentsCount > 1 ? 's' : ''} en ville (criminalité ${metrics.crimeIndex}%) ! Cliquez sur les zones rouges pour envoyer une patrouille.`
            : `🚨 La criminalité atteint ${metrics.crimeIndex}% ! Renforcez les commissariats, affectez des patrouilles ou ouvrez un QG d'Intervention.`,
        hashtag: '#Insécurité',
        sentiment: 'angry',
      },
      {
        role: 'Commerçant',
        text: `🔫 Cambriolages et trafics perturbent nos avenues (${metrics.crimeIndex}% de criminalité) : les passants évitent les rues dangereuses !`,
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

  // PRIORITY 5: Positive praises (Seaport, Airport, Pedestrians/Bus lines, Tourism boom, Export boom, Skyscrapers)
  if (tierPool.length === 0) {
    if (metrics.airportCount > 0) {
      tierPool.push({
        role: 'Voyageuse ravie',
        text:
          airportExpanded || airportModernized
            ? `✈️ Le grand Aéroport International (${airportExpanded ? 'double piste' : 'terminal modernisé'}) propulse le tourisme à ${metrics.tourismVisitors.toLocaleString('fr-FR')} visiteurs !`
            : `✈️ L'Aéroport International fait décoller la métropole ! Les gros-porteurs amènent ${metrics.tourismVisitors.toLocaleString('fr-FR')} visiteurs sur le littoral.`,
        hashtag: '#AéroportMétropole',
        sentiment: 'satisfied',
      });
    }
    if (metrics.seaportCount > 0) {
      tierPool.push({
        role: 'Capitaine maritime',
        text: seaportCruiseReady
          ? `🚢 Paquebots de croisière et grands cargos accostent au Port rénové ! Exportations à +${formatMillions(metrics.exportIncome * 48)}/jour.`
          : seaportExpanded
            ? `🚢 Le Port Maritime agrandi tourne à plein régime avec ses nouveaux quais (+${formatMillions(metrics.exportIncome * 48)}/jour) !`
            : `🚢 Les grands porte-conteneurs entrent au Port Maritime ! Nos exportations bondissent à +${formatMillions(metrics.exportIncome * 48)}/jour.`,
        hashtag: '#PortMaritime',
        sentiment: 'satisfied',
      });
    }
    if (metrics.stationCount >= 2 || metrics.trainPassengers > 0) {
      tierPool.push({
        role: 'Navetteur ferroviaire',
        text:
          neighbor && neighbor.railLinked && neighbor.stance !== 'annexed'
            ? `🚆 Le train express relie nos gares jusqu’à ${neighbor.name} (${metrics.trainPassengers} voyageurs) ! Le trafic routier respire.`
            : `🚆 Les nouveaux trains de voyageurs (${metrics.stationCount} gares, ${metrics.trainPassengers} passagers) fluidifient toute la métropole !`,
        hashtag: '#RéseauFerroviaire',
        sentiment: 'satisfied',
      });
    }
    if (neighbor && neighbor.stance === 'annexed') {
      tierPool.push({
        role: 'Chroniqueur urbain',
        text: `🏛️ L’intégration de ${neighbor.name} double l’envergure de notre métropole : ses gisements et sa gare servent désormais nos citoyens !`,
        hashtag: '#GrandeMétropole',
        sentiment: 'satisfied',
      });
    }
    if (metrics.pedestriansCount > 24 && metrics.busLineCount > 0) {
      tierPool.push({
        role: 'Usagère du bus',
        text: `🚶‍♂️ Les trottoirs sont vivants et sûrs : habitants et navetteurs prennent le bus aux arrêts (${metrics.busLineCount} ligne${metrics.busLineCount > 1 ? 's' : ''}) jusqu’aux commerces !`,
        hashtag: '#MobilitéDouce',
        sentiment: 'satisfied',
      });
    } else if (metrics.busLineCount > 0 && metrics.busPassengers > 0) {
      tierPool.push({
        role: 'Usagère du bus',
        text: `🚌 Quel confort ce réseau de bus (${metrics.busLineCount} ligne${metrics.busLineCount > 1 ? 's' : ''}, ${metrics.busPassengers} passagers) ! Les avenues respirent beaucoup mieux.`,
        hashtag: '#MobilitéDouce',
        sentiment: 'satisfied',
      });
    }
    if (skiCount > 0) {
      tierPool.push({
        role: 'Moniteur de ski',
        text: `⛷️ Les télécabines tournent à plein régime sur nos sommets ! La Station de Ski attire touristes et amateurs de glisse.`,
        hashtag: '#StationDeSki',
        sentiment: 'satisfied',
      });
    }
    if (amusementCount > 0) {
      tierPool.push({
        role: 'Visiteur émerveillé',
        text: `🎡 La grande roue et le grand huit du Parc d’attractions font vibrer toute la métropole jusqu’à la tombée du soir !`,
        hashtag: '#ParcAttractions',
        sentiment: 'satisfied',
      });
    }
    if (waterParkCount > 0) {
      tierPool.push({
        role: 'Famille en vacances',
        text: `🌊 Toboggans géants et bassin à vagues : le Parc aquatique est la nouvelle star estivale du littoral !`,
        hashtag: '#ParcAquatique',
        sentiment: 'satisfied',
      });
    }
    if (neighbor && neighbor.stance !== 'annexed' && neighbor.mountainOutposts >= 3) {
      tierPool.push({
        role: 'Observateur alpin',
        text: `🏔️ ${neighbor.name} fortifie les montagnes du Nord avec ses chalets, barrages hydroélectriques et avant-postes frontaliers.`,
        hashtag: '#ExpansionAlpine',
        sentiment: neighbor.relation >= 45 ? 'satisfied' : 'warning',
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
