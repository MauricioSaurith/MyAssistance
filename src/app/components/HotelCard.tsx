import { motion } from "motion/react";
import { Star, MapPin, Wifi, Coffee, Dumbbell } from "lucide-react";
const HOTEL_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1445019980597-93fa8acb246c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080";

interface HotelCardProps {
  name: string;
  location: string;
  rating: number;
  price: string;
  image: string;
  amenities?: string[];
  onDetailsClick?: () => void;
  detailsOpen?: boolean;
}

export function HotelCard({
  name,
  location,
  rating,
  price,
  image,
  amenities = [],
  onDetailsClick,
  detailsOpen = false,
}: HotelCardProps) {
  const amenityIcons: Record<string, any> = {
    wifi: Wifi,
    breakfast: Coffee,
    gym: Dumbbell,
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.02, y: -4 }}
      className="luxury-panel overflow-hidden rounded-lg"
    >
      {/* Image */}
      <div className="relative h-48 overflow-hidden">
        <img
          src={image}
          alt={name}
          className="w-full h-full object-cover"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src === HOTEL_FALLBACK_IMAGE) return;
            target.src = HOTEL_FALLBACK_IMAGE;
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <div className="absolute right-3 top-3 flex items-center gap-1 rounded-lg border border-[#ead7b5]/20 bg-[#f4ead8]/95 px-3 py-1.5 shadow-lg backdrop-blur-sm">
          <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
          <span className="text-sm font-semibold text-[#100d09]">{rating}</span>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <h4 className="mb-1 font-semibold text-[#f4ead8]">{name}</h4>
        <div className="mb-3 flex items-center gap-1 text-sm text-[#b7a88f]">
          <MapPin className="w-3.5 h-3.5" />
          <span>{location}</span>
        </div>

        {/* Amenities */}
        {amenities.length > 0 && (
          <div className="flex gap-2 mb-3">
            {amenities.map((amenity) => {
              const Icon = amenityIcons[amenity] || Wifi;
              return (
                <div
                  key={amenity}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#ead7b5]/14 bg-[#f4ead8]/8"
                >
                  <Icon className="h-4 w-4 text-[#dec28b]" />
                </div>
              );
            })}
          </div>
        )}

        {/* Price */}
        <div className="flex items-center justify-between border-t border-[#ead7b5]/10 pt-3">
          <div>
            <span className="text-lg font-semibold text-[#dec28b]">{price}</span>
            <span className="ml-1 text-sm text-[#8f8069]">/ noche</span>
          </div>
          <button
            type="button"
            onClick={onDetailsClick}
            className="luxury-secondary-button rounded-lg px-4 py-2 text-sm font-medium"
          >
            {detailsOpen ? "Ver menos" : "Ver más"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
