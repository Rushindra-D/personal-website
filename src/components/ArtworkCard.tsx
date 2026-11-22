import React from "react";
import { Maximize2 } from "lucide-react";
import type { Artwork } from "../data/artworks";

interface ArtworkCardProps {
  artwork: Artwork;
  onClick: () => void;
  index?: number;
}

export const ArtworkCard: React.FC<ArtworkCardProps> = ({ artwork, onClick, index }) => {
  const altText = artwork.visualDescription
    ? `${artwork.title} — ${artwork.visualDescription}`
    : artwork.title;

  return (
    <article
      className="group bg-[#FDFBF7] border border-[#EAE3D6] rounded-sm p-4 sm:p-5 hover:border-[#B89F7B] hover:shadow-[0_8px_30px_rgb(0,0,0,0.03)] transition-all duration-300 flex flex-col justify-between"
    >
      {/* Interactive Image Container Trigger for Lightbox */}
      <button
        type="button"
        onClick={onClick}
        aria-label={`View enlarged sketch: ${artwork.title}`}
        className="relative aspect-4/3 w-full overflow-hidden rounded bg-[#F7F3EB] border border-[#EFE9DD] block text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#856E4E] focus-visible:ring-offset-2"
      >
        <img
          src={artwork.image}
          alt={altText}
          width={artwork.width || 800}
          height={artwork.height || 600}
          loading="lazy"
          className="w-full h-full object-cover object-center group-hover:scale-102 transition-transform duration-500 ease-out"
        />
        <div className="absolute inset-0 bg-[#221E1B]/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <span className="p-3 bg-[#FDFBF7]/90 rounded-full text-[#221E1B] shadow-md transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
            <Maximize2 className="w-4 h-4" />
          </span>
        </div>
      </button>

      {/* Metadata & Editorial Caption */}
      <div className="mt-5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#968D81] uppercase tracking-wider">
          <span>{index !== undefined ? `Plate ${String(index + 1).padStart(2, "0")}` : "Sketch"}</span>
          <span>{artwork.medium}</span>
        </div>
        <h3 className="font-serif text-xl font-medium text-[#221E1B] group-hover:text-[#856E4E] transition-colors">
          <button
            type="button"
            onClick={onClick}
            className="text-left font-serif text-xl font-medium text-[#221E1B] group-hover:text-[#856E4E] transition-colors focus:outline-none focus-visible:underline cursor-pointer"
          >
            {artwork.title}
          </button>
        </h3>
        <p className="font-serif italic text-sm text-[#856E4E] leading-snug">
          {artwork.editorialCaption}
        </p>
        <p className="text-xs text-[#736B61] line-clamp-2 pt-1 leading-relaxed">
          {artwork.visualDescription}
        </p>
      </div>
    </article>
  );
};
