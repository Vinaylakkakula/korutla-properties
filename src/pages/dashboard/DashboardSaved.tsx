import React from 'react';
import { useFavorites } from '../../context/FavoritesContext';
import { propertyService } from '../../services/propertyService';
import PropertyCard from '../../components/ui/PropertyCard';
import Button from '../../components/ui/Button';
import { EmptyBlock } from '../../components/common/AsyncState';

export const DashboardSaved: React.FC = () => {
  const { favorites } = useFavorites();
  const savedProps = propertyService.getAllProperties().filter((p) => favorites.includes(p.id));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">Saved Properties</h2>
        <p className="text-xs text-mutedGray mt-0.5">Your shortlisted houses, apartments, plots and farm land.</p>
      </div>

      {savedProps.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedProps.map((p, idx) => (
            <PropertyCard key={p.id} property={p} index={idx} />
          ))}
        </div>
      ) : (
        <EmptyBlock
          title="No saved properties yet"
          hint="Tap the heart on any listing to save it here."
          action={
            <Button to="/buy" variant="primary" size="sm">
              Browse Properties
            </Button>
          }
        />
      )}
    </div>
  );
};

export default DashboardSaved;
