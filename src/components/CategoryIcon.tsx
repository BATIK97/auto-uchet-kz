import {
  CircleParking,
  Cog,
  Disc3,
  Droplets,
  FileCheck2,
  Fuel,
  Package,
  Route,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { CategoryId } from '../types';

interface CategoryIconProps {
  category: CategoryId;
  className?: string;
}

export function CategoryIcon({ category, className = 'w-5 h-5' }: CategoryIconProps) {
  switch (category) {
    case 'fuel':
      return <Fuel className={className} />;
    case 'maintenance':
      return <Droplets className={className} />;
    case 'parts':
      return <Cog className={className} />;
    case 'repair':
      return <Wrench className={className} />;
    case 'wash':
      return <Sparkles className={className} />;
    case 'tires':
      return <Disc3 className={className} />;
    case 'docs':
      return <FileCheck2 className={className} />;
    case 'toll':
      return <Route className={className} />;
    case 'parking':
      return <CircleParking className={className} />;
    default:
      return <Package className={className} />;
  }
}
