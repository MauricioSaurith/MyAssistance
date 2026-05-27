import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Send, Mic, Plane } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { ReactNode } from "react";
import { ChatMessage } from "./ChatMessage";
import { useLanguage } from "../../contexts/LanguageContext";
import { HotelCard } from "./HotelCard";
import { supabase } from "../../lib/supabase";
import { deleteItineraryDetails, HotelStay, ItineraryDetails, getItineraryDetails, getLastTripId, saveItineraryDetails, setLastTripId } from "../../lib/itineraryDetails";
import { AgentAction, AgentChatResponse, AgentFlightOffer, AgentHotelResult, AgentTrip, sendAgentChat } from "../../lib/agentApi";

type ChatCardPayload = {
  destination: string;
  startDate: string;
  endDate: string;
  budget: string;
  details: ItineraryDetails;
};

type ChatMessageItem = {
  type: "user" | "ai";
  content: string;
  card?: ReactNode;
};

type HotelOption = {
  name: string;
  location: string;
  rating: number;
  pricePerNight: string;
  image: string;
  amenities: string[];
  highlights: string[];
};

type FlightOption = {
  label: string;
  flights: ItineraryDetails["flights"];
  budget: string;
};

type ChatChangeRequest = {
  type: "flights" | "hotel";
  tripId: string | number;
  destination: string;
  startDate: string;
  endDate: string;
};

function syncTripDetailsWithUpdatedTrip(trip: AgentTrip) {
  const previousDetails = getItineraryDetails(trip.id);
  if (!previousDetails) return;

  saveItineraryDetails(trip.id, {
    ...previousDetails,
    hotel: previousDetails.hotel
      ? {
          ...previousDetails.hotel,
          location: trip.destination || previousDetails.hotel.location,
          checkIn: trip.start_date,
          checkOut: trip.end_date,
        }
      : previousDetails.hotel,
  });
}

export function AIChat() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, lang } = useLanguage();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      type: "ai",
      content: lang === 'es'
        ? "Hola, soy tu asistente personal de viajes. A donde te gustaria viajar?"
        : "Hi, I'm your personal travel assistant. Where would you like to travel?",
    },
  ]);
  const [savingProposal, setSavingProposal] = useState(false);
  const [savingHotel, setSavingHotel] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const pendingChatActionRef = useRef(false);
  const completedChatActionsRef = useRef<Set<string>>(new Set());
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const suggestions = [
    lang === "es"
      ? "Viajar al Eje Cafetero"
      : "Travel to the Coffee Region",
    lang === "es"
      ? "Buscar vuelos a Cartagena del 12 al 16 de julio"
      : "Find flights to Cartagena from July 12 to 16",
    lang === "es"
      ? "Ver mis viajes planeados"
      : "Show my planned trips",
  ];

  const buildInstantFrontendReply = (rawInput: string): ChatMessageItem | null => {
    const normalized = rawInput.trim().toLowerCase();
    if (/^(hola|hello|hi|buenas|holi|hey)\b/.test(normalized)) {
      return {
        type: "ai",
        content: "Hola. Puedo ayudarte a buscar vuelos y alojamientos. Dime destino y fechas, por ejemplo: Bogota a Medellin del 10 al 15 de junio.",
      };
    }
    return null;
  };

  const buildEjeCafeteroFlightsPayload = (startDate: string, endDate: string): ChatCardPayload => ({
    destination: "Eje Cafetero (Salento, Filandia y Pereira)",
    startDate,
    endDate,
    budget: "$398.000 - $515.000 COP (vuelos)",
    details: {
      flights: [
        {
          date: startDate,
          route: "Bogotá (BOG) → Pereira (PEI)",
          airline: "JetSMART",
          time: "09:10 - 10:08",
          price: "$189.000 COP",
        },
        {
          date: endDate,
          route: "Pereira (PEI) → Bogotá (BOG)",
          airline: "JetSMART",
          time: "20:05 - 21:02",
          price: "$209.000 COP",
        },
      ],
      hotel: null,
    },
  });

  const ejeCafeteroHotelOptions: HotelOption[] = [
    {
      name: "Hotel Bosques del Saman",
      location: "Pereira, Risaralda",
      rating: 4.8,
      pricePerNight: "$230.000 COP",
      image: "https://images.unsplash.com/photo-1564501049412-61c2a3083791?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
      amenities: ["wifi", "breakfast"],
      highlights: ["Desayuno incluido", "Piscina climatizada", "A 15 min del aeropuerto"],
    },
    {
      name: "Hacienda Cafetera La Palma",
      location: "Salento, Quindio",
      rating: 4.7,
      pricePerNight: "$225.000 COP",
      image: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
      amenities: ["wifi", "breakfast", "gym"],
      highlights: ["Vista al paisaje cafetero", "Tour de cafe incluido", "Check-in flexible"],
    },
  ];

  const buildEjeCafeteroFlightAlternatives = (startDate: string, endDate: string): FlightOption[] => [
      {
        label: "Opción flexible",
        budget: "$398.000 COP",
        flights: [
          {
            date: startDate,
            route: "Bogotá (BOG) → Pereira (PEI)",
            airline: "JetSMART",
            time: "09:10 - 10:08",
            price: "$189.000 COP",
          },
          {
            date: endDate,
            route: "Pereira (PEI) → Bogotá (BOG)",
            airline: "JetSMART",
            time: "20:05 - 21:02",
            price: "$209.000 COP",
          },
        ],
      },
      {
        label: "Opción cómoda",
        budget: "$515.000 COP",
        flights: [
          {
            date: startDate,
            route: "Bogotá (BOG) → Armenia (AXM)",
            airline: "Avianca",
            time: "06:35 - 07:34",
            price: "$255.000 COP",
          },
          {
            date: endDate,
            route: "Armenia (AXM) → Bogotá (BOG)",
            airline: "LATAM",
            time: "17:25 - 18:24",
            price: "$260.000 COP",
          },
        ],
      },
    ];

  const runChatActionOnce = async (
    actionKey: string,
    action: () => void | Promise<void>,
    options: { keepCompletedOnError?: boolean } = {}
  ) => {
    if (pendingChatActionRef.current || completedChatActionsRef.current.has(actionKey)) return;

    pendingChatActionRef.current = true;
    completedChatActionsRef.current.add(actionKey);

    try {
      await action();
    } catch (error) {
      if (!options.keepCompletedOnError) {
        completedChatActionsRef.current.delete(actionKey);
      }
      throw error;
    } finally {
      pendingChatActionRef.current = false;
    }
  };

  const DatePickerCard = ({ onConfirm }: { onConfirm: (startDate: string, endDate: string) => void }) => {
    const today = new Date().toISOString().slice(0, 10);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [error, setError] = useState("");

    const handleConfirm = () => {
      if (!startDate || !endDate) {
        setError("Selecciona fecha de ida y fecha de regreso.");
        return;
      }

      if (endDate <= startDate) {
        setError("La fecha de regreso debe ser posterior a la ida.");
        return;
      }

      setError("");
      void onConfirm(startDate, endDate);
    };

    return (
      <div className="luxury-panel space-y-4 rounded-lg p-4 text-[#f4ead8]">
        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wide text-[#dec28b]">
            Fechas para Eje Cafetero
          </h4>
          <p className="text-xs text-gray-300 mt-1">
            Por ahora el demo solo arma vuelos hacia el Eje Cafetero. Elige tus fechas y te muestro 2 opciones.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs text-gray-300">Fecha de ida</span>
            <input
              type="date"
              min={today}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="luxury-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-gray-300">Fecha de regreso</span>
            <input
              type="date"
              min={startDate || today}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="luxury-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>
        {error && <p className="text-xs text-red-200">{error}</p>}
        <button
          onClick={handleConfirm}
          className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold"
        >
          Buscar vuelos para estas fechas
        </button>
      </div>
    );
  };

  const HotelOptionsCard = ({
    request,
    intro,
  }: {
    request: ChatChangeRequest;
    intro?: string;
  }) => {
    const [expandedHotels, setExpandedHotels] = useState<Record<string, boolean>>({});

    return (
      <div className="space-y-4">
        {intro && <p className="text-sm text-gray-200">{intro}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ejeCafeteroHotelOptions.map((option) => {
            const expansionKey = `${request.tripId}-${option.name}`;
            const expanded = Boolean(expandedHotels[expansionKey]);

            return (
              <div key={option.name} className="space-y-3">
                <HotelCard
                  name={option.name}
                  location={option.location}
                  rating={option.rating}
                  price={option.pricePerNight}
                  image={option.image}
                  amenities={option.amenities}
                  detailsOpen={expanded}
                  onDetailsClick={() =>
                    setExpandedHotels((prev) => ({
                      ...prev,
                      [expansionKey]: !prev[expansionKey],
                    }))
                  }
                />
                <div className="space-y-2 rounded-lg border border-[#ead7b5]/12 bg-[#f4ead8]/7 p-3 text-xs text-[#e6d8c1]">
                  <p>Check-in: {request.startDate}</p>
                  <p>Check-out: {request.endDate}</p>
                  <button
                    onClick={() =>
                      setExpandedHotels((prev) => ({
                        ...prev,
                        [expansionKey]: !prev[expansionKey],
                      }))
                    }
                    className="font-semibold text-[#dec28b] transition-colors hover:text-[#f4ead8]"
                  >
                    {expanded ? "Ver menos" : "Ver más"}
                  </button>
                  {expanded && (
                    <div className="space-y-1 border-t border-[#ead7b5]/10 pt-2">
                      <p className="font-semibold text-[#f4ead8]">Incluye:</p>
                      {option.highlights.map((item) => (
                        <p key={item}>• {item}</p>
                      ))}
                      <p>• Incluye fechas seleccionadas en tu itinerario</p>
                      <p>• Precio por noche: {option.pricePerNight}</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => saveHotelOptionForTrip(request, option)}
                  disabled={savingHotel}
                  className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingHotel ? "Guardando hotel..." : `Seleccionar ${option.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const saveFlightAlternativeForTrip = (request: ChatChangeRequest, option: FlightOption) => {
    void runChatActionOnce(`change-flights:${request.tripId}`, () => {
    const previousDetails = getItineraryDetails(request.tripId) ?? { flights: [], hotel: null };
    saveItineraryDetails(request.tripId, {
      ...previousDetails,
      flights: option.flights,
    });
    setLastTripId(request.tripId);
    setMessages((prev) => [
      ...prev,
      {
        type: "ai",
        content: `Listo. Reemplacé los vuelos por la ${option.label.toLowerCase()} en tu itinerario.`,
        card: (
          <button
            onClick={() => navigate("/itineraries")}
            className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold md:w-auto"
          >
            Ver itinerario actualizado
          </button>
        ),
      },
    ]);
    });
  };

  const saveHotelOptionForTrip = (request: ChatChangeRequest, option: HotelOption) => {
    void runChatActionOnce(`change-hotel:${request.tripId}`, () => {
    const previousDetails = getItineraryDetails(request.tripId) ?? { flights: [], hotel: null };
    const hotel: HotelStay = {
      name: option.name,
      location: option.location,
      checkIn: request.startDate,
      checkOut: request.endDate,
      pricePerNight: option.pricePerNight,
      image: option.image,
    };
    saveItineraryDetails(request.tripId, {
      ...previousDetails,
      hotel,
    });
    setLastTripId(request.tripId);
    setMessages((prev) => [
      ...prev,
      {
        type: "ai",
        content: `Listo. Cambié el hotel a "${option.name}" en tu itinerario.`,
        card: (
          <button
            onClick={() => navigate("/itineraries")}
            className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold md:w-auto"
          >
            Ver itinerario actualizado
          </button>
        ),
      },
    ]);
    });
  };

  const buildFlightChangeCard = (request: ChatChangeRequest) => (
    <div className="space-y-4">
      {buildEjeCafeteroFlightAlternatives(request.startDate, request.endDate).map((option) => (
        <div key={option.label} className="luxury-panel space-y-3 rounded-lg p-4 text-[#f4ead8]">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold uppercase tracking-wide text-[#dec28b]">{option.label}</h4>
            <span className="text-xs text-gray-300">{option.budget}</span>
          </div>
          {option.flights.map((flight) => (
            <div key={`${option.label}-${flight.date}-${flight.route}`} className="flex items-start gap-3 rounded-lg border border-[#ead7b5]/10 bg-black/20 p-3">
              <Plane className="mt-0.5 h-4 w-4 text-[#dec28b]" />
              <div>
                <p className="text-sm font-medium">{flight.route}</p>
                <p className="text-xs text-[#b7a88f]">
                  {flight.date} • {flight.airline} • {flight.time} • {flight.price}
                </p>
              </div>
            </div>
          ))}
          <button
            onClick={() => saveFlightAlternativeForTrip(request, option)}
            className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            Usar estos vuelos
          </button>
        </div>
      ))}
    </div>
  );

  const showFlightOptionsForDates = (startDate: string, endDate: string) => {
    void runChatActionOnce(`show-flights:${startDate}:${endDate}`, () => {
    const options = buildEjeCafeteroFlightAlternatives(startDate, endDate);
    setMessages((prev) => [
      ...prev,
      {
        type: "ai",
        content: `Listo. Para viajar al Eje Cafetero del ${startDate} al ${endDate}, encontré estas 2 opciones de vuelos. Elige una para guardarla en Mis itinerarios.`,
        card: (
          <div className="space-y-4">
            {options.map((option) => (
              <div key={option.label} className="luxury-panel space-y-3 rounded-lg p-4 text-[#f4ead8]">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-[#dec28b]">{option.label}</h4>
                  <span className="text-xs text-gray-300">{option.budget}</span>
                </div>
                {option.flights.map((flight) => (
                  <div key={`${option.label}-${flight.date}-${flight.route}`} className="flex items-start gap-3 rounded-lg border border-[#ead7b5]/10 bg-black/20 p-3">
                    <Plane className="mt-0.5 h-4 w-4 text-[#dec28b]" />
                    <div>
                      <p className="text-sm font-medium">{flight.route}</p>
                      <p className="text-xs text-[#b7a88f]">
                        {flight.date} • {flight.airline} • {flight.time} • {flight.price}
                      </p>
                    </div>
                  </div>
                ))}
                <button
                  onClick={() =>
                    saveProposalToItineraries({
                      ...buildEjeCafeteroFlightsPayload(startDate, endDate),
                      budget: option.budget,
                      details: {
                        flights: option.flights,
                        hotel: null,
                      },
                    })
                  }
                  disabled={savingProposal}
                  className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingProposal ? "Guardando..." : "Aceptar estos vuelos"}
                </button>
              </div>
            ))}
          </div>
        ),
      },
    ]);
    });
  };

  const buildHotelChangeCard = (request: ChatChangeRequest) => (
    <HotelOptionsCard request={request} />
  );

  const showHotelOptionsForTrip = (request: ChatChangeRequest) => {
    void runChatActionOnce(`show-hotels:${request.tripId}`, () => {
    setMessages((prev) => [
      ...prev,
      {
        type: "user",
        content: "Sí, quiero agendar hotel",
      },
      {
        type: "ai",
        content: `En las fechas que seleccionaste, del ${request.startDate} al ${request.endDate}, hay estas dos opciones de hoteles.`,
        card: (
          <HotelOptionsCard
            request={request}
            intro="Puedes abrir Ver más para revisar lo que incluye cada hotel antes de seleccionarlo."
          />
        ),
      },
    ]);
    });
  };

  const declineHotelsForNow = (actionKey = "decline-hotels") => {
    void runChatActionOnce(actionKey, () => {
    setMessages((prev) => [
      ...prev,
      {
        type: "user",
        content: "No, por ahora no",
      },
      {
        type: "ai",
        content: "Está bien. Quedo atento por si luego quieres agregar hotel u organizar otra parte del viaje.",
      },
    ]);
    });
  };

  useEffect(() => {
    const request = (location.state as any)?.chatRequest as ChatChangeRequest | undefined;
    if (!request?.tripId) return;

    setLastTripId(request.tripId);
    const nextMessage: ChatMessageItem = request.type === "flights"
      ? {
          type: "ai",
          content: `Traje más opciones de vuelos para ${request.destination}. Elige una para reemplazar los vuelos actuales.`,
          card: buildFlightChangeCard(request),
        }
      : {
          type: "ai",
          content: `Traje más opciones de hotel para ${request.destination}. Elige una para reemplazar el hotel actual.`,
          card: buildHotelChangeCard(request),
        };

    setMessages((prev) => [...prev, nextMessage]);
    navigate(location.pathname, { replace: true, state: {} });
  }, [location, navigate]);

  const saveProposalToItineraries = async (payload: ChatCardPayload) => {
    if (savingProposal) return;
    const actionKey = `save-flights:${payload.startDate}:${payload.endDate}`;
    if (pendingChatActionRef.current || completedChatActionsRef.current.has(actionKey)) return;

    pendingChatActionRef.current = true;
    completedChatActionsRef.current.add(actionKey);
    setSavingProposal(true);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    if (!user) {
      setMessages((prev) => [
        ...prev,
        {
          type: "ai",
          content: "Para guardar el viaje, primero debes iniciar sesión en tu cuenta.",
        },
      ]);
      setSavingProposal(false);
      pendingChatActionRef.current = false;
      completedChatActionsRef.current.delete(actionKey);
      return;
    }

    const { data: insertedTrip, error } = await supabase
      .from("trips")
      .insert({
        user_id: user.id,
        destination: payload.destination,
        start_date: payload.startDate,
        end_date: payload.endDate,
        budget: payload.budget,
      })
      .select("id")
      .single();

    if (error || !insertedTrip?.id) {
      setMessages((prev) => [
        ...prev,
        {
          type: "ai",
          content: "No pude guardar este viaje ahora. Intenta de nuevo en unos segundos.",
        },
      ]);
      setSavingProposal(false);
      pendingChatActionRef.current = false;
      completedChatActionsRef.current.delete(actionKey);
      return;
    }

    saveItineraryDetails(insertedTrip.id, payload.details);
    setLastTripId(insertedTrip.id);

    setMessages((prev) => [
      ...prev,
      {
        type: "ai",
        content: "Listo. Guardé los vuelos en Mis itinerarios. ¿Quieres que también agendemos hotel para esas fechas?",
        card: (
          <div className="space-y-3">
            <button
              onClick={() => navigate("/calendar")}
              className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold md:w-auto"
            >
              Ver Calendario
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <button
                onClick={() =>
                  showHotelOptionsForTrip({
                    type: "hotel",
                    tripId: insertedTrip.id,
                    destination: payload.destination,
                    startDate: payload.startDate,
                    endDate: payload.endDate,
                  })
                }
                className="luxury-primary-button rounded-lg px-4 py-2.5 text-sm font-semibold"
              >
                Sí, agendar hotel
              </button>
              <button
                onClick={() => declineHotelsForNow(`decline-hotels:${insertedTrip.id}`)}
                className="luxury-secondary-button rounded-lg px-4 py-2.5 text-sm font-semibold"
              >
                No, por ahora
              </button>
            </div>
          </div>
        ),
      },
    ]);

    setSavingProposal(false);
    pendingChatActionRef.current = false;
  };

  const saveHotelForLatestEjeTrip = async (option: HotelOption) => {
    if (savingHotel) return;
    const actionKey = `save-latest-hotel:${option.name}`;
    if (pendingChatActionRef.current || completedChatActionsRef.current.has(actionKey)) return;

    pendingChatActionRef.current = true;
    completedChatActionsRef.current.add(actionKey);
    setSavingHotel(true);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) {
      setMessages((prev) => [
        ...prev,
        { type: "ai", content: "Para guardar el hotel, primero debes iniciar sesión." },
      ]);
      setSavingHotel(false);
      pendingChatActionRef.current = false;
      completedChatActionsRef.current.delete(actionKey);
      return;
    }

    const lastTripId = getLastTripId();
    let targetTrip: any = null;

    if (lastTripId) {
      const { data: byIdTrip } = await supabase
        .from("trips")
        .select("id, destination, start_date, end_date")
        .eq("id", lastTripId)
        .eq("user_id", user.id)
        .single();
      if (byIdTrip) {
        targetTrip = byIdTrip;
      }
    }

    if (!targetTrip) {
      const { data: trips, error } = await supabase
        .from("trips")
        .select("id, destination, start_date, end_date, created_at")
        .eq("user_id", user.id)
        .ilike("destination", "%Eje Cafetero%")
        .order("created_at", { ascending: false });

      if (error || !trips?.length) {
        setMessages((prev) => [
          ...prev,
          {
            type: "ai",
            content: "No encontré un viaje del Eje Cafetero para asociar hotel. Primero acepta los vuelos.",
          },
        ]);
        setSavingHotel(false);
        pendingChatActionRef.current = false;
        completedChatActionsRef.current.delete(actionKey);
        return;
      }

      targetTrip = trips.find((trip: any) => {
        const details = getItineraryDetails(trip.id);
        return Boolean(details?.flights?.length);
      });
    }

    if (!targetTrip) {
      setMessages((prev) => [
        ...prev,
        {
          type: "ai",
          content: "Primero acepta y guarda los vuelos para poder registrar el hotel.",
        },
      ]);
      setSavingHotel(false);
      pendingChatActionRef.current = false;
      completedChatActionsRef.current.delete(actionKey);
      return;
    }

    const previousDetails = getItineraryDetails(targetTrip.id) ?? { flights: [], hotel: null };
    const hotel: HotelStay = {
      name: option.name,
      location: option.location,
      checkIn: targetTrip.start_date,
      checkOut: targetTrip.end_date,
      pricePerNight: option.pricePerNight,
      image: option.image,
    };

    saveItineraryDetails(targetTrip.id, {
      ...previousDetails,
      hotel,
    });
    setLastTripId(targetTrip.id);

    setMessages((prev) => [
      ...prev,
      {
        type: "ai",
        content: `Perfecto. Guardé el hotel "${option.name}" en tu viaje del Eje Cafetero. Ya aparece marcado en el calendario.`,
        card: (
          <button
            onClick={() => navigate("/calendar")}
            className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold md:w-auto"
          >
            Ver Calendario
          </button>
        ),
      },
    ]);

    setSavingHotel(false);
    pendingChatActionRef.current = false;
  };

  const buildAgentFlightCards = (offers: AgentFlightOffer[]) => (
    <div className="space-y-4">
      {offers.map((offer, index) => (
        <div key={offer.id} className="luxury-panel space-y-3 rounded-lg p-4 text-[#f4ead8]">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold uppercase tracking-wide text-[#dec28b]">
              {offer.owner || `Opcion ${index + 1}`}
            </h4>
            <span className="text-xs text-[#b7a88f]">{offer.budget}</span>
          </div>
          {offer.flights.map((flight) => (
            <div key={`${offer.id}-${flight.date}-${flight.route}-${flight.time}`} className="flex items-start gap-3 rounded-lg border border-[#ead7b5]/10 bg-black/20 p-3">
              <Plane className="mt-0.5 h-4 w-4 text-[#dec28b]" />
              <div>
                <p className="text-sm font-medium">{flight.route}</p>
                <p className="text-xs text-[#b7a88f]">
                  {flight.date} • {flight.airline} • {flight.time} • {flight.price}
                </p>
              </div>
            </div>
          ))}
          <button
            onClick={() => saveProposalToItineraries(offer.details)}
            disabled={savingProposal}
            className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingProposal ? "Guardando..." : "Guardar esta opcion"}
          </button>
        </div>
      ))}
    </div>
  );

  const buildAgentHotelCards = (hotels: AgentHotelResult[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {hotels.map((hotel) => (
        <div key={`${hotel.name}-${hotel.location}`} className="space-y-3">
          <HotelCard
            name={hotel.name}
            location={hotel.location}
            rating={hotel.rating}
            price={hotel.pricePerNight}
            image={hotel.image}
            amenities={hotel.amenities}
          />
          <div className="space-y-1 rounded-lg border border-[#ead7b5]/12 bg-[#f4ead8]/7 p-3 text-xs text-[#e6d8c1]">
            {hotel.checkIn && hotel.checkOut && <p>Estadia: {hotel.checkIn} al {hotel.checkOut}</p>}
            {hotel.highlights.map((item) => (
              <p key={item}>• {item}</p>
            ))}
          </div>
          {hotel.link ? (
            <a
              href={hotel.link}
              target="_blank"
              rel="noreferrer"
              className="luxury-primary-button block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold"
            >
              Ver alojamiento
            </a>
          ) : null}
        </div>
      ))}
    </div>
  );

  const buildAgentCard = (response: AgentChatResponse) => {
    const flights = response.data?.flights || [];
    const hotels = response.data?.hotels || [];
    const actions = response.data?.actions || [];

    if (!flights.length && !hotels.length && !actions.length) return undefined;

    return (
      <div className="space-y-4">
        {flights.length ? buildAgentFlightCards(flights) : null}
        {hotels.length ? buildAgentHotelCards(hotels) : null}
        {actions.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <button
              onClick={() => navigate("/calendar")}
              className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              Ver calendario
            </button>
            <button
              onClick={() => navigate("/itineraries")}
              className="luxury-secondary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              Ver itinerarios
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const applyAgentActions = (actions: AgentAction[]) => {
    actions.forEach((action) => {
      if (action.type === "trip_cancelled") {
        deleteItineraryDetails(action.tripId);
        return;
      }

      if (action.type === "trip_updated") {
        syncTripDetailsWithUpdatedTrip(action.trip);
        setLastTripId(action.trip.id);
      }
    });
  };

  const buildDemoFallbackResponse = (rawInput: string): ChatMessageItem => {
    const lowerInput = rawInput.toLowerCase();
    const isEjePrompt = lowerInput.includes("eje cafetero") || lowerInput.includes("salento") || lowerInput.includes("cafetero");
    const isHotelPrompt =
      lowerInput.includes("hotel") ||
      lowerInput.includes("hote") ||
      lowerInput.includes("hosped") ||
      lowerInput.includes("quedar");
    const aiResponse: ChatMessageItem = {
      type: "ai",
      content: t('chat.aiResponsePrefix'),
    };

    if (isHotelPrompt) {
      const lastTripId = getLastTripId();
      const lastTripDetails = lastTripId ? getItineraryDetails(lastTripId) : null;
      aiResponse.content = lastTripDetails?.flights?.length
        ? "Claro. ¿Quieres que también agendemos hotel para las fechas de tu último viaje al Eje Cafetero?"
        : "Para agendar hotel primero necesito que aceptes vuelos del Eje Cafetero y sus fechas.";
      aiResponse.card = lastTripDetails?.flights?.length && lastTripId ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            onClick={() =>
              showHotelOptionsForTrip({
                type: "hotel",
                tripId: lastTripId,
                destination: "Eje Cafetero (Salento, Filandia y Pereira)",
                startDate: lastTripDetails.flights[0]?.date ?? "",
                endDate: lastTripDetails.flights[lastTripDetails.flights.length - 1]?.date ?? "",
              })
            }
            className="luxury-primary-button rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            Sí, agendar hotel
          </button>
          <button
            onClick={() => declineHotelsForNow(`decline-hotels:${lastTripId}`)}
            className="luxury-secondary-button rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            No, por ahora
          </button>
        </div>
      ) : undefined;
      return aiResponse;
    }

    if (isEjePrompt) {
      aiResponse.content = "Perfecto. Por ahora tengo habilitado el flujo del Eje Cafetero. ¿En qué fechas quieres volar?";
      aiResponse.card = <DatePickerCard onConfirm={showFlightOptionsForDates} />;
      return aiResponse;
    }

    aiResponse.content = "Hola, solo puedo agendar viajes al Eje Cafetero por el momento.";
    aiResponse.card = (
      <button
        onClick={() => {
          void runChatActionOnce("start-eje-flow", () => {
            setMessages((prev) => [
              ...prev,
              {
                type: "user",
                content: "Quiero viajar al Eje Cafetero",
              },
              {
                type: "ai",
                content: "Perfecto. Por ahora tengo habilitado el flujo del Eje Cafetero. ¿En qué fechas quieres volar?",
                card: <DatePickerCard onConfirm={showFlightOptionsForDates} />,
              },
            ]);
          });
        }}
        className="luxury-primary-button w-full rounded-lg px-4 py-2.5 text-sm font-semibold md:w-auto"
      >
        Agendar viaje al Eje Cafetero
      </button>
    );
    return aiResponse;
  };

  const handleSend = async (overrideInput?: string) => {
    const trimmedInput = (overrideInput ?? input).trim();
    if (!trimmedInput || sendingMessage) return;

    const userMessage = { type: "user", content: trimmedInput };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    const instantFrontendReply = buildInstantFrontendReply(trimmedInput);
    if (instantFrontendReply) {
      setMessages((prev) => [...prev, instantFrontendReply]);
      return;
    }

    setSendingMessage(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const conversation = [
        ...messages.map((message) => ({
          role: message.type === "user" ? "user" as const : "assistant" as const,
          content: message.content,
        })),
        { role: "user" as const, content: trimmedInput },
      ];

      const response = await sendAgentChat(conversation, {
        accessToken: session?.access_token ?? null,
      });
      applyAgentActions(response.data?.actions || []);
      setMessages((prev) => [
        ...prev,
        {
          type: "ai",
          content: response.reply,
          card: buildAgentCard(response),
        },
      ]);
    } catch (error) {
      console.error("Agent API unavailable, falling back to demo mode:", error);
      setMessages((prev) => [...prev, buildDemoFallbackResponse(trimmedInput)]);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    void handleSend(suggestion);
  };

  const scrollComposerIntoView = () => {
    window.setTimeout(() => {
      inputRef.current?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });

      const container = messagesContainerRef.current;
      if (!container) return;

      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }, 180);
  };

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Chat Header - Smaller on mobile */}
      <div className="flex-shrink-0 border-b border-[#ead7b5]/10 bg-[#090705]/60 px-4 py-3 backdrop-blur-xl md:px-6 md:py-4">
        <div className="flex items-center gap-2 md:gap-3">
          <motion.div
            initial={{ opacity: 0.82 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ead7b5]/24 bg-[#15100a] shadow-lg shadow-black/30 md:h-10 md:w-10"
          >
            <span className="text-[8px] font-bold text-[#dec28b] md:text-[10px]">MTA</span>
          </motion.div>
          <div>
            <h2 className="text-sm font-semibold text-[#f4ead8] md:text-base">{t('chat.header')}</h2>
            <p className="text-[10px] text-[#b7a88f] md:text-xs">{t('chat.subheader')}</p>
          </div>
        </div>
      </div>

      {/* Messages Area - Responsive padding */}
      <div
        ref={messagesContainerRef}
        className="luxury-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-6">
          {messages.map((message, index) => (
            <ChatMessage
              key={index}
              type={message.type}
              content={message.content}
              card={message.card}
            />
          ))}
          {sendingMessage ? (
            <ChatMessage
              type="ai"
              content="Estoy buscando opciones para ti..."
            />
          ) : null}
        </div>
      </div>

      {/* Input Area - Adjusted for mobile keyboards */}
      <div
        className="flex-shrink-0 border-t border-[#ead7b5]/10 bg-[#090705]/72 px-4 py-3 backdrop-blur-xl md:px-6 md:py-4"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto w-full max-w-5xl">
          {/* Suggestions - Horizontal scroll on mobile */}
          <AnimatePresence>
            {messages.length <= 1 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="mask-linear-right mb-3 flex gap-2 overflow-x-auto pb-1 md:mb-4"
              >
                <div className="flex min-w-max gap-2 pr-4">
                  {suggestions.map((suggestion, index) => (
                    <motion.button
                      key={suggestion}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: index * 0.05 }}
                      onClick={() => handleSuggestionClick(suggestion)}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="whitespace-nowrap rounded-lg border border-[#ead7b5]/14 bg-[#f4ead8]/6 px-3 py-1.5 text-[11px] font-medium text-[#e6d8c1] transition-all hover:bg-[#f4ead8]/10 md:px-4 md:py-2 md:text-sm"
                    >
                      {suggestion}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Input - More compact on mobile */}
          <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={scrollComposerIntoView}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={t('chat.inputPlaceholder')}
            autoComplete="off"
            enterKeyHint="send"
            className="luxury-input w-full rounded-lg py-3.5 pl-4 pr-24 text-sm md:py-4 md:pr-28 md:text-base"
          />

          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1 md:gap-2">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="rounded-lg p-1.5 transition-colors hover:bg-[#f4ead8]/8 md:p-2"
              aria-label="Voz"
            >
              <Mic className="h-4 w-4 text-[#8f8069] md:h-5 md:w-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => handleSend()}
              disabled={!input.trim() || sendingMessage}
              className="luxury-primary-button rounded-lg p-2.5 transition-all disabled:cursor-not-allowed disabled:opacity-50 md:p-3"
              aria-label="Enviar"
            >
              <Send className="h-4 w-4 text-[#100d09] md:h-5 md:w-5" />
            </motion.button>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}
