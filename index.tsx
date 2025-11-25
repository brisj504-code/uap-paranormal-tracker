import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI, Type } from "@google/genai";
import L from "leaflet";

// --- Types ---

interface AppLocation {
  lat: number;
  lng: number;
  name: string;
}

interface CredibilityAnalysis {
  sourceReliability: string;
  crossReference: string;
  mediaAuthenticity: string;
  linguisticAnalysis: string;
}

interface CredibilityBreakdown {
  score: number;
  analysis: CredibilityAnalysis;
}

interface Report {
  id: string;
  title: string;
  description: string;
  date: string;
  type: "UAP" | "USO" | "Paranormal";
  location: AppLocation;
  sourceUrl: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  credibility: CredibilityBreakdown;
  userSubmitted: boolean;
}

// --- Configuration ---

const AI_MODEL = "gemini-2.5-flash";
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1518546305927-5a555bb7020d?q=80&w=2069&auto=format&fit=crop";

// --- Helper Functions ---

const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Radius of the earth in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return d;
};

const getVideoEmbedUrl = (url?: string) => {
  if (!url) return null;
  // Handle YouTube
  const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
  if (ytMatch && ytMatch[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=0&rel=0`;
  }
  return null;
};

// --- Seed Data ---

const SEED_REPORTS: Report[] = [
  {
    id: "seed-1",
    title: "Tic-Tac Object off Baja Coast",
    description: "Witnessed a white tic-tac shaped object moving erratically near the water surface. No visible propulsion. Engaged by F/A-18s.",
    date: "2004-11-14",
    type: "UAP",
    location: { lat: 31.8, lng: -117.2, name: "Baja California Coast" },
    sourceUrl: "https://www.history.com/news/uss-nimitz-2004-tic-tac-ufo-encounter",
    mediaUrl: "https://www.youtube.com/watch?v=6rWOtrke0HY", 
    mediaType: "video",
    credibility: {
      score: 92,
      analysis: {
        sourceReliability: "High - Confirmed by US Navy sensors and pilot testimony.",
        crossReference: "Corroborated by radar data from USS Princeton.",
        mediaAuthenticity: "FLIR footage released and verified by DoD.",
        linguisticAnalysis: "Technical, precise military communication.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-13",
    title: "Lake Huron Octagonal Object",
    description: "F-16 shot down an octagonal object with strings hanging off it at 20,000ft. Debris never recovered despite massive search.",
    date: "2023-02-12",
    type: "UAP",
    location: { lat: 45.0, lng: -82.4, name: "Lake Huron, MI" },
    sourceUrl: "https://www.cnn.com/2023/02/12/politics/lake-huron-object/index.html",
    mediaUrl: "https://images.unsplash.com/photo-1621253459950-e83c0765d752?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 98,
      analysis: {
        sourceReliability: "Extremely High - Official DoD operational statement.",
        crossReference: "Part of the Feb 2023 North American shootdown series.",
        mediaAuthenticity: "No visual release, but event officially acknowledged.",
        linguisticAnalysis: "Clinical military briefing.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-11",
    title: "Eglin AFB Sensor Malfunction",
    description: "During a test mission, pilots encountered a diamond-shaped formation. FLIR and radar systems failed simultaneously upon approach.",
    date: "2023-01-26",
    type: "UAP",
    location: { lat: 30.45, lng: -86.55, name: "Eglin AFB, Florida" },
    sourceUrl: "https://gaetz.house.gov/media/press-releases/congressman-matt-gaetz-demands-transparency-uap-sightings-eglin-air-force",
    mediaUrl: "https://images.unsplash.com/photo-1552554664-984339890637?auto=format&fit=crop&q=80&w=1000",
    credibility: {
      score: 94,
      analysis: {
        sourceReliability: "Very High - Congressional testimony by Rep. Matt Gaetz based on pilot briefing.",
        crossReference: "Corroborated by multiple flight crews.",
        mediaAuthenticity: "Classified sensor data referenced in hearing.",
        linguisticAnalysis: "Formal congressional record.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-14",
    title: "Jellyfish UAP (Iraq)",
    description: "Leaked military drone footage shows a jellyfish-like entity moving over a base, changing temperatures, and entering water.",
    date: "2024-01-09",
    type: "UAP",
    location: { lat: 33.3, lng: 44.3, name: "Anbar Province, Iraq" },
    sourceUrl: "https://news.sky.com/story/jellyfish-ufo-video-released-by-documentary-maker-jeremy-corbell-13045237",
    mediaUrl: "https://www.youtube.com/watch?v=au_S1dC5v6I",
    mediaType: "video",
    credibility: {
      score: 89,
      analysis: {
        sourceReliability: "High - Verified as US military platform footage.",
        crossReference: "Witness testimony from base personnel.",
        mediaAuthenticity: "Conflicting analysis (smudge vs object), but source is genuine.",
        linguisticAnalysis: "Investigative journalism release.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-2",
    title: "Shadow Figure in St. Augustine Lighthouse",
    description: "During a night tour, a shadow figure was seen walking the catwalk. Temperature dropped 15 degrees instantly.",
    date: "2024-01-02",
    type: "Paranormal",
    location: { lat: 29.88, lng: -81.28, name: "St. Augustine, FL" },
    sourceUrl: "https://www.visitstaugustine.com/article/haunted-st-augustine-lighthouse",
    mediaUrl: "https://images.unsplash.com/photo-1506456018-97f903822294?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 45,
      analysis: {
        sourceReliability: "Moderate - Known tourist location, prone to suggestion.",
        crossReference: "Frequent reports, but lack physical evidence.",
        mediaAuthenticity: "Image is grainy, likely pareidolia.",
        linguisticAnalysis: "Emotive, sensation-seeking language.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-3",
    title: "Baltic Sea Anomaly",
    description: "Sonar picked up a 60m disc-shaped object at 80m depth. Divers reported electrical equipment failure within 200m.",
    date: "2011-06-19",
    type: "USO",
    location: { lat: 60.0, lng: 19.5, name: "Baltic Sea" },
    sourceUrl: "https://www.livescience.com/22467-baltic-sea-anomaly-explained.html",
    mediaUrl: "https://images.unsplash.com/photo-1682686581854-5e71f58e7e3f?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 65,
      analysis: {
        sourceReliability: "Mixed - Independent treasure hunting team.",
        crossReference: "Geologists suggest glacial deposit formation.",
        mediaAuthenticity: "Sonar scans are authentic but ambiguous.",
        linguisticAnalysis: "Descriptive but speculative regarding origins.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-4",
    title: "Phoenix Lights",
    description: "Mass sighting of a V-shaped formation of lights passing over the city. Thousands of witnesses reported silence and massive size.",
    date: "1997-03-13",
    type: "UAP",
    location: { lat: 33.44, lng: -112.07, name: "Phoenix, AZ" },
    sourceUrl: "https://www.azcentral.com/story/news/local/phoenix-history/2022/03/13/phoenix-lights-ufo-sighting-1997-what-happened/6997005001/",
    mediaUrl: "https://images.unsplash.com/photo-1517411032315-54ef2cb003ac?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 88,
      analysis: {
        sourceReliability: "High - Mass witness event including governor.",
        crossReference: "Matches flight path data across state.",
        mediaAuthenticity: "Video evidence exists, though quality varies.",
        linguisticAnalysis: "Consistent reporting across diverse witness pool.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-18",
    title: "Yukon Cylinder Shootdown",
    description: "Small cylindrical object shot down by F-22 over Canadian territory. Search called off due to 'weather' and terrain issues.",
    date: "2023-02-11",
    type: "UAP",
    location: { lat: 63.63, lng: -135.76, name: "Yukon, Canada" },
    sourceUrl: "https://www.bbc.com/news/world-us-canada-64605447",
    mediaUrl: "https://images.unsplash.com/photo-1517260739337-6799d2ab9af0?auto=format&fit=crop&q=80&w=1000",
    credibility: {
      score: 97,
      analysis: {
        sourceReliability: "Very High - Prime Minister statement.",
        crossReference: "NORAD logs.",
        mediaAuthenticity: "No visual release.",
        linguisticAnalysis: "Official state communication.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-5",
    title: "Rendlesham Forest Incident",
    description: "US Air Force personnel witnessed strange lights and a landed craft in the forest outside RAF Woodbridge.",
    date: "1980-12-26",
    type: "UAP",
    location: { lat: 52.08, lng: 1.43, name: "Suffolk, UK" },
    sourceUrl: "https://www.bbc.com/news/uk-england-suffolk-55325244",
    mediaUrl: "https://images.unsplash.com/photo-1448375240586-dfd8d3f5d885?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 90,
      analysis: {
        sourceReliability: "High - Military police and base commander witnesses.",
        crossReference: "Physical trace radiation levels recorded.",
        mediaAuthenticity: "Official memos (Halt Memo) verified.",
        linguisticAnalysis: "Sober, factual reporting by trained observers.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-6",
    title: "Skinwalker Ranch Activity",
    description: "Repeated sightings of large wolf-like creatures impervious to bullets and poltergeist activity reported by research teams.",
    date: "2023-08-15",
    type: "Paranormal",
    location: { lat: 40.25, lng: -109.88, name: "Uintah County, UT" },
    sourceUrl: "https://www.history.com/shows/the-secret-of-skinwalker-ranch",
    mediaUrl: "https://images.unsplash.com/photo-1516934024742-b461fba47600?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 75,
      analysis: {
        sourceReliability: "Medium - Scientific team present but commercial interests involved.",
        crossReference: "Decades of local folklore match current reports.",
        mediaAuthenticity: "RF interference often cited for lack of clear footage.",
        linguisticAnalysis: "Mix of scientific data and dramatic narrative.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-15",
    title: "USS Omaha Transmedium Sphere",
    description: "Navy LCS captures spherical object flying over ocean then splashing down. Submarine search found no debris.",
    date: "2019-07-15",
    type: "USO",
    location: { lat: 32.5, lng: -117.5, name: "San Diego Coast, CA" },
    sourceUrl: "https://www.nbcnews.com/news/us-news/leaked-navy-video-appears-show-ufo-off-california-n1267246",
    mediaUrl: "https://www.youtube.com/watch?v=4-mbk7QJ224",
    mediaType: "video",
    credibility: {
      score: 96,
      analysis: {
        sourceReliability: "Extremely High - Official US Navy footage authenticated by Pentagon.",
        crossReference: "Radar data confirms object velocity.",
        mediaAuthenticity: "Video released by Jeremy Corbell, verified by DoD.",
        linguisticAnalysis: "Military chatter confirms visual and sensor lock.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-7",
    title: "Aguadilla Airport Object",
    description: "Object tracked by thermal imaging moving from air to ocean without splashing, splitting into two distinct objects.",
    date: "2013-04-25",
    type: "USO",
    location: { lat: 18.49, lng: -67.13, name: "Aguadilla, Puerto Rico" },
    sourceUrl: "https://www.explorescu.org/post/2013-aguadilla-puerto-rico-uap-incident-report-a-detailed-analysis",
    mediaUrl: "https://www.youtube.com/watch?v=SriiC8YKrE8",
    mediaType: "video",
    credibility: {
      score: 85,
      analysis: {
        sourceReliability: "High - US Customs and Border Protection thermal camera.",
        crossReference: "Radar confirmation of object.",
        mediaAuthenticity: "Leaked official video analysis supports anomalous movement.",
        linguisticAnalysis: "Operational commentary confirms visual contact.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-19",
    title: "Pacific Ocean 'Fast Movers'",
    description: "Commercial pilots reporting 'racetrack' patterns of bright lights moving at mach speeds above the Pacific.",
    date: "2024-08-10",
    type: "UAP",
    location: { lat: 35.0, lng: -140.0, name: "North Pacific Ocean" },
    sourceUrl: "https://www.bbc.com/future/article/20240209-uap-pilots-reporting-ufo-sightings",
    mediaUrl: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&q=80&w=1000",
    credibility: {
      score: 88,
      analysis: {
        sourceReliability: "High - Multiple airline captains.",
        crossReference: "Starlink satellites ruled out due to non-orbital maneuvers.",
        mediaAuthenticity: "Cockpit videos verified.",
        linguisticAnalysis: "Technical aviation terminology used.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-8",
    title: "O'Hare Airport Saucer",
    description: "Employees and pilots witnessed a metallic disc hovering over Gate C17, which then shot up through clouds leaving a clear hole.",
    date: "2006-11-07",
    type: "UAP",
    location: { lat: 41.97, lng: -87.90, name: "Chicago, IL" },
    sourceUrl: "https://www.chicagotribune.com/2007/01/01/in-the-sky-a-bird-a-plane-a-ufo/",
    mediaUrl: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 82,
      analysis: {
        sourceReliability: "High - Aviation professionals on duty.",
        crossReference: "FAA recorded no radar blip, but audio tapes confirm sightings.",
        mediaAuthenticity: "No photos, but sketches and audio are consistent.",
        linguisticAnalysis: "Serious concern for flight safety expressed.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-12",
    title: "Las Vegas 'Backyard Alien'",
    description: "Family reported 8-10ft tall beings in backyard after seeing a green fireball crash. Police bodycam captured the fireball.",
    date: "2023-05-01",
    type: "Paranormal",
    location: { lat: 36.17, lng: -115.13, name: "Las Vegas, NV" },
    sourceUrl: "https://www.nbcnews.com/news/us-news/las-vegas-police-bodycam-video-captures-ufo-sighting-family-claims-rcna88444",
    mediaUrl: "https://images.unsplash.com/photo-1605218427368-3334863f631c?auto=format&fit=crop&q=80&w=1000",
    credibility: {
      score: 60,
      analysis: {
        sourceReliability: "Moderate - Police bodycam confirmed meteor, beings unverified.",
        crossReference: "Meteor confirmed by American Meteor Society.",
        mediaAuthenticity: "Bodycam authentic; backyard video inconclusive.",
        linguisticAnalysis: "Panic evident in 911 call, consistent narrative.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-9",
    title: "Stanley Hotel Activity",
    description: "Guests in room 217 report luggage being unpacked and lights flickering. Piano music heard from empty ballroom.",
    date: "2024-02-14",
    type: "Paranormal",
    location: { lat: 40.38, lng: -105.52, name: "Estes Park, CO" },
    sourceUrl: "https://www.travelchannel.com/shows/ghost-adventures/articles/stanley-hotel",
    mediaUrl: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 55,
      analysis: {
        sourceReliability: "Low - High incentive for tourism promotion.",
        crossReference: "Historical association with Stephen King/The Shining.",
        mediaAuthenticity: "Anecdotal only.",
        linguisticAnalysis: "Promotional and atmospheric language.",
      },
    },
    userSubmitted: false,
  },
  {
    id: "seed-17",
    title: "Mage UFO Incident",
    description: "Massive crash retrieval operation alleged by thousands of locals. Social media censorship observed immediately after.",
    date: "2020-05-13",
    type: "UAP",
    location: { lat: -22.65, lng: -43.04, name: "Magé, Brazil" },
    sourceUrl: "https://www.vice.com/en/article/ufo-over-mage-brazil-sparks-social-media-panic-and-conspiracies/",
    mediaUrl: "https://images.unsplash.com/photo-1549488347-1941d719e787?auto=format&fit=crop&q=80&w=1000",
    credibility: {
      score: 68,
      analysis: {
        sourceReliability: "Mixed - Mass witness but heavy official denial.",
        crossReference: "Seismic activity recorded at crash time.",
        mediaAuthenticity: "Videos largely removed or debunked, but volume of reports is high.",
        linguisticAnalysis: "Urgent, chaotic social media footprint.",
      }
    },
    userSubmitted: false,
  },
  {
    id: "seed-10",
    title: "Shag Harbour Incident",
    description: "Large object witnessed crashing into the harbour. Navy divers found yellow foam but no debris. Officially classified as 'dark object'.",
    date: "1967-10-04",
    type: "USO",
    location: { lat: 43.50, lng: -65.65, name: "Nova Scotia, Canada" },
    sourceUrl: "https://novascotia.ca/archives/virtual/ufo/",
    mediaUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=1000",
    mediaType: "image",
    credibility: {
      score: 95,
      analysis: {
        sourceReliability: "Very High - RCMP and Government records.",
        crossReference: "Multiple witnesses from shore and fishing boats.",
        mediaAuthenticity: "Official government documents available.",
        linguisticAnalysis: "Official investigative reports.",
      },
    },
    userSubmitted: false,
  }
];

// --- Components ---

const CredibilityBadge = ({ score }: { score: number }) => {
  let color = "bg-red-500";
  let icon = "fa-exclamation-triangle";
  let label = "Low Integrity";
  
  if (score >= 80) {
    color = "bg-emerald-500";
    icon = "fa-check-circle";
    label = "High Integrity";
  } else if (score >= 50) {
    color = "bg-yellow-500";
    icon = "fa-info-circle";
    label = "Mixed Integrity";
  }

  return (
    <div className={`flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-bold text-white ${color} w-fit shadow-sm`}>
      <i className={`fas ${icon}`}></i>
      <span>{score}% {label}</span>
    </div>
  );
};

const ImageWithFallback = ({ src, alt, className }: { src?: string; alt: string; className: string }) => {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_IMAGE);
  const [error, setError] = useState(false);

  useEffect(() => {
    setImgSrc(src || FALLBACK_IMAGE);
    setError(false);
  }, [src]);

  return (
    <img 
      src={error ? FALLBACK_IMAGE : imgSrc} 
      alt={alt} 
      className={className}
      onError={() => {
        if (!error) {
            setError(true);
            setImgSrc(FALLBACK_IMAGE);
        }
      }}
    />
  );
};

const ReportCard: React.FC<{ report: Report; onClick: () => void; userLoc: AppLocation | null; isSaved: boolean }> = ({ report, onClick, userLoc, isSaved }) => {
  const dist = userLoc
    ? calculateDistance(userLoc.lat, userLoc.lng, report.location.lat, report.location.lng).toFixed(0)
    : null;

  return (
    <div
      onClick={onClick}
      className="bg-slate-800 hover:bg-slate-750 border border-slate-700 rounded-xl p-4 cursor-pointer transition-all hover:border-cyan-500/50 hover:shadow-lg hover:shadow-cyan-900/10 flex flex-col gap-3 group relative overflow-hidden"
    >
      <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
         {isSaved && <i className="fas fa-bookmark text-cyan-400 drop-shadow-md"></i>}
      </div>

      <div className="flex justify-between items-start gap-2">
        <h3 className="font-bold text-lg text-slate-100 leading-snug">{report.title}</h3>
      </div>
      
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className={`px-2 py-0.5 rounded text-slate-900 font-bold uppercase tracking-wider text-[10px]
          ${report.type === 'UAP' ? 'bg-cyan-400' : report.type === 'USO' ? 'bg-blue-400' : 'bg-purple-400'}`}>
          {report.type}
        </span>
        <span className="flex items-center"><i className="fas fa-calendar-alt mr-1 opacity-70"></i>{report.date}</span>
        {dist && <span className="flex items-center text-cyan-200/70"><i className="fas fa-location-arrow mr-1"></i>{dist} km</span>}
      </div>

      <p className="text-sm text-slate-300 line-clamp-2">{report.description}</p>
      
      <div className="mt-auto pt-3 flex justify-between items-center border-t border-slate-700/50">
        <CredibilityBadge score={report.credibility.score} />
        <div className="flex gap-2 text-slate-500">
           {report.mediaType === 'video' && <i className="fas fa-video" title="Video attached"></i>}
           {report.mediaType === 'image' && <i className="fas fa-image" title="Image attached"></i>}
           {isSaved && <i className="fas fa-bookmark text-cyan-500 md:hidden"></i>}
        </div>
      </div>
    </div>
  );
};

const MapView = ({ reports, onSelect, userLoc, focusedReport }: { reports: Report[]; onSelect: (r: Report) => void; userLoc: AppLocation | null; focusedReport: Report | null }) => {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    
    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
          minZoom: 2,
          maxZoom: 18,
          maxBounds: [[-90, -180], [90, 180]],
          maxBoundsViscosity: 1.0,
          worldCopyJump: false
      }).setView([20, 0], 2);
      
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        attribution: '&copy; OSM &copy; CARTO',
        maxZoom: 19,
        noWrap: true,
        bounds: [[-90, -180], [90, 180]]
      }).addTo(mapRef.current);
      
      markersRef.current = L.layerGroup().addTo(mapRef.current);
    }

    // Update markers
    if (markersRef.current) {
      markersRef.current.clearLayers();

      const uapIcon = L.divIcon({ html: '<div class="relative"><i class="fas fa-circle text-cyan-500/20 text-4xl absolute -top-1 -left-1 animate-ping"></i><i class="fas fa-rocket text-cyan-400 text-2xl drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]"></i></div>', className: 'bg-transparent', iconSize: [24, 24] });
      const usoIcon = L.divIcon({ html: '<div class="relative"><i class="fas fa-water text-blue-400 text-2xl drop-shadow-[0_0_10px_rgba(96,165,250,0.8)]"></i></div>', className: 'bg-transparent', iconSize: [24, 24] });
      const paranormalIcon = L.divIcon({ html: '<div class="relative"><i class="fas fa-ghost text-purple-400 text-2xl drop-shadow-[0_0_10px_rgba(192,132,252,0.8)]"></i></div>', className: 'bg-transparent', iconSize: [24, 24] });
      const userIcon = L.divIcon({ html: '<div class="w-4 h-4 bg-blue-500 rounded-full border-2 border-white shadow-lg pulse-ring"></div>', className: 'bg-transparent', iconSize: [16, 16] });

      if (userLoc) {
        L.marker([userLoc.lat, userLoc.lng], { icon: userIcon })
          .addTo(markersRef.current)
          .bindPopup("Your Location");
      }

      reports.forEach((r) => {
        let icon = uapIcon;
        if (r.type === 'USO') icon = usoIcon;
        if (r.type === 'Paranormal') icon = paranormalIcon;

        const marker = L.marker([r.location.lat, r.location.lng], { icon })
          .addTo(markersRef.current!)
          .bindTooltip(r.title, { direction: 'top', offset: [0, -20], className: 'bg-slate-800 text-white border-0 px-2 py-1 rounded shadow-xl' });
        
        marker.on('click', () => onSelect(r));
      });
    }
  }, [reports, userLoc]);

  // Handle FlyTo
  useEffect(() => {
    if (mapRef.current && focusedReport) {
        mapRef.current.flyTo([focusedReport.location.lat, focusedReport.location.lng], 9, {
            animate: true,
            duration: 1.5
        });
    }
  }, [focusedReport]);

  return <div ref={containerRef} className="h-full w-full z-0 bg-slate-900" />;
};

const Modal = ({ report, onClose, onSave, isSaved }: { report: Report; onClose: () => void; onSave: () => void; isSaved: boolean }) => {
  if (!report) return null;

  const embedUrl = getVideoEmbedUrl(report.mediaUrl);
  const isVideo = report.mediaType === 'video' || !!embedUrl;
  const finalVideoUrl = embedUrl || report.mediaUrl;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="bg-slate-800 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto flex flex-col md:flex-row border border-slate-700 relative">
        
        <button onClick={onClose} className="absolute top-4 right-4 z-20 w-8 h-8 flex items-center justify-center bg-black/50 hover:bg-black/70 rounded-full text-white transition-colors border border-white/10">
          <i className="fas fa-times"></i>
        </button>

        {/* Left: Visuals & Core Info */}
        <div className="md:w-5/12 p-0 bg-black flex flex-col relative shrink-0">
            <div className="relative w-full h-64 md:h-full min-h-[300px] bg-slate-900">
                {isVideo && finalVideoUrl ? (
                   <div className="w-full h-full relative">
                        <iframe 
                            src={finalVideoUrl}
                            className="w-full h-full absolute inset-0 z-10" 
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                        ></iframe>
                        <ImageWithFallback src={FALLBACK_IMAGE} alt={report.title} className="w-full h-full object-cover opacity-50 absolute inset-0 z-0" />
                   </div>
                ) : (
                    <ImageWithFallback src={report.mediaUrl} alt={report.title} className="w-full h-full object-cover opacity-90" />
                )}
                
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-slate-900 via-slate-900/80 to-transparent p-6 pt-20 z-10 pointer-events-none">
                    <div className="flex flex-wrap gap-2 mb-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold text-slate-900 uppercase tracking-wide
                        ${report.type === 'UAP' ? 'bg-cyan-400' : report.type === 'USO' ? 'bg-blue-400' : 'bg-purple-400'}`}>
                        {report.type}
                        </span>
                    </div>
                    <h2 className="text-2xl font-bold text-white leading-tight shadow-black drop-shadow-md">{report.title}</h2>
                </div>
            </div>
        </div>

        {/* Right: Details & Analysis */}
        <div className="md:w-7/12 p-6 md:p-8 flex flex-col overflow-y-auto">
          <div className="flex items-center gap-4 text-sm text-slate-400 mb-6 border-b border-slate-700 pb-4">
             <span className="flex items-center"><i className="far fa-calendar-alt mr-2 text-cyan-400"></i>{report.date}</span>
             <span className="flex items-center"><i className="fas fa-map-marker-alt mr-2 text-cyan-400"></i>{report.location.name}</span>
          </div>

          <p className="text-slate-300 text-lg leading-relaxed mb-8">{report.description}</p>
          
          <div className="bg-slate-700/30 rounded-xl p-6 border border-slate-700/50 mb-6">
             <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <i className="fas fa-fingerprint text-cyan-400"></i> Credibility Analysis
                </h3>
                <div className={`text-xl font-bold ${report.credibility.score >= 80 ? 'text-emerald-400' : report.credibility.score >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                   {report.credibility.score}/100
                </div>
             </div>
             
             <div className="space-y-3">
                 {[
                     { l: 'Source', v: report.credibility.analysis.sourceReliability, i: 'fa-book' },
                     { l: 'Corroboration', v: report.credibility.analysis.crossReference, i: 'fa-network-wired' },
                     { l: 'Media', v: report.credibility.analysis.mediaAuthenticity, i: 'fa-photo-video' },
                     { l: 'Linguistics', v: report.credibility.analysis.linguisticAnalysis, i: 'fa-language' },
                 ].map((item, idx) => (
                     <div key={idx} className="text-sm">
                         <span className="text-cyan-200 font-semibold block mb-0.5"><i className={`fas ${item.i} w-5 text-center mr-1`}></i> {item.l}</span>
                         <span className="text-slate-400">{item.v}</span>
                     </div>
                 ))}
             </div>
          </div>

          <div className="mt-auto flex gap-3 pt-4 border-t border-slate-700">
             <button 
                onClick={onSave} 
                className={`flex-1 py-3 rounded-lg font-bold transition-all flex items-center justify-center gap-2
                ${isSaved ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-700 hover:bg-slate-600 text-slate-200'}`}
             >
               <i className={`fas ${isSaved ? 'fa-check' : 'fa-bookmark'}`}></i> 
               {isSaved ? 'Saved to Library' : 'Save Report'}
             </button>
             
             {report.sourceUrl && (
                 <a 
                    href={report.sourceUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex-1 bg-cyan-900/30 hover:bg-cyan-900/50 text-cyan-400 border border-cyan-900/50 py-3 rounded-lg font-bold transition-all flex items-center justify-center gap-2"
                 >
                   <i className="fas fa-external-link-alt"></i> Original Source
                 </a>
             )}
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

const App = () => {
  const [activeTab, setActiveTab] = useState<"map" | "list" | "saved" | "submit">("map");
  const [reports, setReports] = useState<Report[]>(SEED_REPORTS);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [userLocation, setUserLocation] = useState<AppLocation | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false); 

  // Filtering & Sorting State
  const [filterType, setFilterType] = useState<"ALL" | "UAP" | "USO" | "Paranormal">("ALL");
  const [timeFrame, setTimeFrame] = useState<"ALL" | "LAST_YEAR" | "LAST_5_YEARS" | "LAST_20_YEARS">("ALL");
  const [sortOption, setSortOption] = useState<"date-desc" | "date-asc" | "credibility-desc" | "distance">("date-desc");

  // Submission State
  const [submitForm, setSubmitForm] = useState({ title: "", description: "", date: new Date().toISOString().split('T')[0], type: "UAP", locationName: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // AI Client
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            name: "Current Location",
          });
        },
        (err) => console.error("Geolocation error:", err)
      );
    }
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => {
      setReports(SEED_REPORTS);
      setSearchQuery("");
      setFilterType("ALL");
      setTimeFrame("ALL");
      setSortOption("date-desc");
      setLoading(false);
    }, 800);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitForm.title || !submitForm.locationName) return;
    
    setIsSubmitting(true);
    try {
        const prompt = `
          Analyze this paranormal report submission:
          Title: ${submitForm.title}
          Description: ${submitForm.description}
          Location Name: ${submitForm.locationName}
          Date: ${submitForm.date}
          Type: ${submitForm.type}

          Tasks:
          1. Estimate approximate latitude and longitude for "${submitForm.locationName}".
          2. Perform credibility analysis (Source=User Witness).
          
          Return JSON:
          {
              "lat": number,
              "lng": number,
              "credibility": {
                  "score": number,
                  "analysis": {
                      "sourceReliability": string,
                      "crossReference": string,
                      "mediaAuthenticity": string,
                      "linguisticAnalysis": string
                  }
              }
          }
        `;

        const result = await ai.models.generateContent({
            model: AI_MODEL,
            contents: prompt,
            config: { responseMimeType: "application/json" }
        });
        
        const data = JSON.parse(result.text);
        
        const newReport: Report = {
            id: `user-${Date.now()}`,
            title: submitForm.title,
            description: submitForm.description,
            date: submitForm.date,
            type: submitForm.type as any,
            location: { lat: data.lat, lng: data.lng, name: submitForm.locationName },
            sourceUrl: "",
            mediaUrl: FALLBACK_IMAGE,
            credibility: data.credibility,
            userSubmitted: true
        };

        setReports(prev => [newReport, ...prev]);
        setSelectedReport(newReport);
        setActiveTab('list');
        setSubmitForm({ title: "", description: "", date: new Date().toISOString().split('T')[0], type: "UAP", locationName: "" });
        setFilterType("ALL"); 
        setSortOption("date-desc");

    } catch (e) {
        console.error(e);
        alert("Failed to analyze report. Please try again.");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setLoading(true);
    
    try {
      const prompt = `
        Search for credible reports of ${searchQuery} globally.
        Include data from:
        1. Declassified Government Reports (FOIA, AARO, DoD).
        2. MUFON (Mutual UFO Network) recent case files.
        3. NUFORC (National UFO Reporting Center).
        
        Return JSON format: Array<Report>.
        Ensure location coordinates are approximate but realistic.
      `;

      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                date: { type: Type.STRING },
                type: { type: Type.STRING, enum: ["UAP", "USO", "Paranormal"] },
                location: {
                  type: Type.OBJECT,
                  properties: {
                    lat: { type: Type.NUMBER },
                    lng: { type: Type.NUMBER },
                    name: { type: Type.STRING },
                  }
                },
                sourceUrl: { type: Type.STRING },
                mediaUrl: { type: Type.STRING },
              }
            }
          }
        }
      });

      const rawReports = JSON.parse(response.text) as any[];
      
      const analyzedReports = await Promise.all(rawReports.map(async (rep: any) => {
        const scorePrompt = `
          Act as a forensic analyst. Analyze credibility of: "${rep.description}".
          Context: Type=${rep.type}, Location=${rep.location.name}.
          Return JSON: { score: number, analysis: { sourceReliability: string, crossReference: string, mediaAuthenticity: string, linguisticAnalysis: string } }
        `;

        const scoreRes = await ai.models.generateContent({
          model: AI_MODEL,
          contents: scorePrompt,
          config: { 
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    score: { type: Type.NUMBER },
                    analysis: {
                        type: Type.OBJECT,
                        properties: {
                            sourceReliability: { type: Type.STRING },
                            crossReference: { type: Type.STRING },
                            mediaAuthenticity: { type: Type.STRING },
                            linguisticAnalysis: { type: Type.STRING },
                        }
                    }
                }
            }
          }
        });

        const scoreData = JSON.parse(scoreRes.text);
        
        return {
          ...rep,
          id: `gen-${Math.random().toString(36).substr(2, 9)}`,
          credibility: scoreData,
          userSubmitted: false,
          mediaUrl: rep.mediaUrl || FALLBACK_IMAGE 
        } as Report;
      }));

      setReports(prev => [...analyzedReports, ...prev]);
      setActiveTab("list");

    } catch (err) {
      console.error("AI Search Failed", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleSave = (id: string) => {
    const newSaved = new Set(savedIds);
    if (newSaved.has(id)) newSaved.delete(id);
    else newSaved.add(id);
    setSavedIds(newSaved);
  };

  const processedReports = useMemo(() => {
    let filtered = reports;

    if (activeTab === 'saved') {
      filtered = filtered.filter(r => savedIds.has(r.id));
    }

    if (filterType !== "ALL") {
      filtered = filtered.filter(r => r.type === filterType);
    }

    if (timeFrame !== "ALL") {
        const now = new Date();
        const cutoff = new Date();
        if (timeFrame === "LAST_YEAR") cutoff.setFullYear(now.getFullYear() - 1);
        if (timeFrame === "LAST_5_YEARS") cutoff.setFullYear(now.getFullYear() - 5);
        if (timeFrame === "LAST_20_YEARS") cutoff.setFullYear(now.getFullYear() - 20);
        
        filtered = filtered.filter(r => {
            const d = new Date(r.date);
            return !isNaN(d.getTime()) && d >= cutoff;
        });
    }

    return [...filtered].sort((a, b) => {
      if (sortOption === "date-desc") return new Date(b.date).getTime() - new Date(a.date).getTime();
      if (sortOption === "date-asc") return new Date(a.date).getTime() - new Date(b.date).getTime();
      if (sortOption === "credibility-desc") return b.credibility.score - a.credibility.score;
      if (sortOption === "distance" && userLocation) {
        return calculateDistance(userLocation.lat, userLocation.lng, a.location.lat, a.location.lng) - 
               calculateDistance(userLocation.lat, userLocation.lng, b.location.lat, b.location.lng);
      }
      return 0;
    });
  }, [reports, filterType, sortOption, userLocation, activeTab, savedIds, timeFrame]);

  const FilterPanel = ({ collapsed = false }: { collapsed?: boolean }) => (
    <div className={`flex flex-col gap-4 ${collapsed ? 'hidden' : 'block'} bg-slate-900/50 p-4 rounded-lg border border-slate-800`}>
        <div>
            <h3 className="text-slate-500 uppercase text-[10px] font-bold mb-2 tracking-wider">Filter By Type</h3>
            <div className="flex gap-2 flex-wrap">
                {['ALL', 'UAP', 'USO', 'Paranormal'].map(type => (
                    <button 
                    key={type}
                    onClick={() => setFilterType(type as any)}
                    className={`px-3 py-1.5 rounded text-xs font-bold transition-all ${filterType === type ? 'bg-cyan-900 text-cyan-400 border border-cyan-500/30' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                    >
                        {type}
                    </button>
                ))}
            </div>
        </div>
        
        <div>
            <h3 className="text-slate-500 uppercase text-[10px] font-bold mb-2 tracking-wider">Timeframe</h3>
            <select 
            value={timeFrame} 
            onChange={(e) => setTimeFrame(e.target.value as any)}
            className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs focus:outline-none focus:border-cyan-500 text-slate-200"
            >
                <option value="ALL">All Time</option>
                <option value="LAST_YEAR">Past Year</option>
                <option value="LAST_5_YEARS">Past 5 Years</option>
                <option value="LAST_20_YEARS">Past 20 Years</option>
            </select>
        </div>

        <div>
            <h3 className="text-slate-500 uppercase text-[10px] font-bold mb-2 tracking-wider">Sort Reports</h3>
            <select 
            value={sortOption} 
            onChange={(e) => setSortOption(e.target.value as any)}
            className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs focus:outline-none focus:border-cyan-500 text-slate-200"
            >
                <option value="date-desc">Newest First</option>
                <option value="date-asc">Oldest First</option>
                <option value="credibility-desc">Highest Credibility</option>
                <option value="distance">Nearest to Me</option>
            </select>
        </div>
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden">
      
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 h-16 flex items-center px-4 gap-4 z-40 shadow-lg shrink-0">
        <div className="flex items-center gap-2 text-xl font-bold tracking-wider text-cyan-400 min-w-fit cursor-pointer" onClick={() => setActiveTab('map')}>
          <i className="fas fa-radar animate-pulse"></i>
          <span className="hidden sm:inline">ParaTrace</span>
        </div>

        <form onSubmit={handleSearch} className="flex-1 max-w-xl mx-auto relative group flex gap-2">
          <div className="relative flex-1">
             <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anomalies (e.g., 'Roswell')"
                className="w-full bg-slate-950/50 border border-slate-700 rounded-full py-2 px-4 pl-10 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all text-sm text-white placeholder-slate-500"
            />
            <i className="fas fa-search absolute left-3.5 top-2.5 text-slate-500 group-focus-within:text-cyan-400 transition-colors"></i>
          </div>
          
          <button 
            type="button"
            onClick={handleRefresh}
            className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 text-cyan-400 flex items-center justify-center transition-colors border border-slate-700 shrink-0"
            title="Refresh Feed"
          >
            <i className={`fas fa-sync-alt ${loading ? 'fa-spin' : ''}`}></i>
          </button>
        </form>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        
        {/* DESKTOP: Left Sidebar (List & Filters) */}
        <aside className="hidden md:flex flex-col w-[400px] border-r border-slate-800 bg-slate-900 z-20 shadow-xl shrink-0">
           <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900 sticky top-0 z-10">
               <span className="text-sm font-bold text-slate-400">{processedReports.length} Reports Found</span>
               <button onClick={() => setIsFilterCollapsed(!isFilterCollapsed)} className="text-cyan-400 text-xs font-bold hover:text-cyan-300">
                  <i className={`fas ${isFilterCollapsed ? 'fa-filter' : 'fa-times'} mr-1`}></i>
                  {isFilterCollapsed ? 'Filters' : 'Close'}
               </button>
           </div>
           
           {!isFilterCollapsed && <div className="p-4 border-b border-slate-800"><FilterPanel collapsed={false} /></div>}

           <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-4">
              {processedReports.map(report => (
                  <ReportCard 
                    key={report.id} 
                    report={report} 
                    onClick={() => setSelectedReport(report)} 
                    userLoc={userLocation}
                    isSaved={savedIds.has(report.id)}
                  />
              ))}
           </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 relative bg-slate-950 w-full h-full">
            
            {/* DESKTOP: Map always visible. MOBILE: Map visible if activeTab is map */}
            <div className={`absolute inset-0 ${activeTab !== 'map' ? 'hidden md:block' : 'block'}`}>
                <MapView reports={reports} onSelect={setSelectedReport} userLoc={userLocation} focusedReport={selectedReport} />
                
                {/* Floating Map Legend */}
                <div className="absolute bottom-20 left-4 right-4 md:bottom-4 md:left-4 md:right-auto pointer-events-none z-[400]">
                    <div className="bg-slate-900/90 backdrop-blur border border-slate-700 p-3 rounded-lg shadow-xl inline-flex gap-4 items-center pointer-events-auto">
                        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-cyan-400 shadow-[0_0_10px_cyan]"></div><span className="text-xs font-bold text-slate-300">UAP</span></div>
                        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-blue-400 shadow-[0_0_10px_blue]"></div><span className="text-xs font-bold text-slate-300">USO</span></div>
                        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-purple-400 shadow-[0_0_10px_purple]"></div><span className="text-xs font-bold text-slate-300">Ghost</span></div>
                    </div>
                </div>
            </div>

            {/* MOBILE ONLY: List View Overlay */}
            <div className={`md:hidden absolute inset-0 bg-slate-950 overflow-y-auto p-4 z-10 ${activeTab === 'list' || activeTab === 'saved' ? 'block' : 'hidden'}`}>
                <div className="mb-4"><FilterPanel /></div>
                <div className="space-y-4 pb-20">
                     {processedReports.length === 0 ? (
                        <div className="text-center py-10 text-slate-500">No reports found.</div>
                     ) : (
                        processedReports.map(report => (
                            <ReportCard 
                              key={report.id} 
                              report={report} 
                              onClick={() => setSelectedReport(report)} 
                              userLoc={userLocation}
                              isSaved={savedIds.has(report.id)}
                            />
                        ))
                     )}
                </div>
            </div>

            {/* Submit View */}
            {activeTab === 'submit' && (
                <div className="absolute inset-0 bg-slate-950 z-50 overflow-y-auto p-4 flex justify-center pb-24 md:pb-4">
                    <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 shadow-2xl h-fit my-auto">
                        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
                            <span className="bg-cyan-500/20 text-cyan-400 p-2 rounded-lg"><i className="fas fa-pen-nib"></i></span>
                            Submit New Report
                        </h2>
                        <form onSubmit={handleUserSubmit} className="space-y-5">
                             <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs uppercase font-bold text-slate-500 mb-1 block">Date</label>
                                    <input 
                                        type="date" 
                                        value={submitForm.date}
                                        onChange={e => setSubmitForm({...submitForm, date: e.target.value})}
                                        className="w-full bg-slate-950 border border-slate-700 rounded p-3 focus:border-cyan-500 outline-none transition-colors" 
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-xs uppercase font-bold text-slate-500 mb-1 block">Type</label>
                                    <select 
                                        value={submitForm.type}
                                        onChange={e => setSubmitForm({...submitForm, type: e.target.value as any})}
                                        className="w-full bg-slate-950 border border-slate-700 rounded p-3 focus:border-cyan-500 outline-none transition-colors"
                                    >
                                        <option>UAP</option>
                                        <option>USO</option>
                                        <option>Paranormal</option>
                                    </select>
                                </div>
                             </div>
                             <div>
                                <label className="text-xs uppercase font-bold text-slate-500 mb-1 block">Title</label>
                                <input 
                                    type="text" 
                                    value={submitForm.title}
                                    onChange={e => setSubmitForm({...submitForm, title: e.target.value})}
                                    className="w-full bg-slate-950 border border-slate-700 rounded p-3 focus:border-cyan-500 outline-none transition-colors" 
                                    placeholder="Short description"
                                    required 
                                />
                             </div>
                             <div>
                                <label className="text-xs uppercase font-bold text-slate-500 mb-1 block">Location Name</label>
                                <input 
                                    type="text" 
                                    value={submitForm.locationName}
                                    onChange={e => setSubmitForm({...submitForm, locationName: e.target.value})}
                                    className="w-full bg-slate-950 border border-slate-700 rounded p-3 focus:border-cyan-500 outline-none transition-colors" 
                                    placeholder="e.g. Rachel, Nevada or 34.1, -118.2"
                                    required 
                                />
                             </div>
                             <div>
                                <label className="text-xs uppercase font-bold text-slate-500 mb-1 block">Details</label>
                                <textarea 
                                    rows={4} 
                                    value={submitForm.description}
                                    onChange={e => setSubmitForm({...submitForm, description: e.target.value})}
                                    className="w-full bg-slate-950 border border-slate-700 rounded p-3 focus:border-cyan-500 outline-none transition-colors" 
                                    placeholder="Describe the event..."
                                    required
                                ></textarea>
                             </div>
                             <div className="flex gap-4">
                                <button type="button" onClick={() => setActiveTab('map')} className="flex-1 bg-slate-800 text-slate-300 font-bold py-4 rounded-xl hover:bg-slate-700">Cancel</button>
                                <button 
                                    disabled={isSubmitting}
                                    className="flex-[2] bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-4 rounded-xl shadow-lg shadow-cyan-900/50 transition-all transform hover:scale-[1.01] flex items-center justify-center gap-2"
                                >
                                    {isSubmitting ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-satellite-dish"></i>}
                                    {isSubmitting ? 'Analyzing...' : 'Analyze & Submit'}
                                </button>
                             </div>
                        </form>
                    </div>
                </div>
            )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden bg-slate-900 border-t border-slate-800 fixed bottom-0 left-0 right-0 h-16 flex justify-around items-center z-50 pb-safe">
         <button onClick={() => setActiveTab('map')} className={`flex flex-col items-center gap-1 p-2 w-16 ${activeTab === 'map' ? 'text-cyan-400' : 'text-slate-500'}`}>
            <i className="fas fa-map text-xl"></i>
            <span className="text-[10px] font-bold">Map</span>
         </button>
         <button onClick={() => setActiveTab('list')} className={`flex flex-col items-center gap-1 p-2 w-16 ${activeTab === 'list' ? 'text-cyan-400' : 'text-slate-500'}`}>
            <i className="fas fa-list text-xl"></i>
            <span className="text-[10px] font-bold">List</span>
         </button>
         <button onClick={() => setActiveTab('submit')} className="bg-cyan-600 text-white rounded-full w-12 h-12 flex items-center justify-center -mt-6 shadow-lg shadow-cyan-900/50 border-4 border-slate-900">
            <i className="fas fa-plus text-lg"></i>
         </button>
         <button onClick={() => setActiveTab('saved')} className={`flex flex-col items-center gap-1 p-2 w-16 ${activeTab === 'saved' ? 'text-cyan-400' : 'text-slate-500'}`}>
            <i className="fas fa-bookmark text-xl"></i>
            <span className="text-[10px] font-bold">Saved</span>
         </button>
      </nav>

      {/* Detail Modal */}
      {selectedReport && (
        <Modal 
            report={selectedReport} 
            onClose={() => setSelectedReport(null)} 
            onSave={() => toggleSave(selectedReport.id)}
            isSaved={savedIds.has(selectedReport.id)}
        />
      )}
    </div>
  );
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);