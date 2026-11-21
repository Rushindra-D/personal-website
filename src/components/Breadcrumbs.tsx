import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className = "" }) => {
  if (!items || items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`text-[11px] font-mono uppercase tracking-wider ${className}`}>
      <ol className="flex items-center flex-wrap gap-1.5 text-[#856E4E]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;

          return (
            <li key={idx} className="inline-flex items-center space-x-1.5">
              {idx > 0 && (
                <ChevronRight className="w-3 h-3 text-[#B8AFA2] shrink-0" aria-hidden="true" />
              )}
              {isLast || !item.path ? (
                <span
                  className="text-[#5C564E] font-medium truncate max-w-[200px] sm:max-w-md"
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.path}
                  className="hover:text-[#221E1B] transition-colors hover:underline underline-offset-4"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
