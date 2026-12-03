import { useQuery } from '@tanstack/react-query';
import { itemTitle, reviewCatalogQueryOptions, type ReviewCatalog } from '@/lib/map/stac/review-catalog-group';

export interface LayerOption {
  value: string; // STAC item id — also the comment thread key (see layerToItemId)
  label: string; // item title
}

const toOptions = (catalog: ReviewCatalog): LayerOption[] =>
  catalog.items
    .map((i) => ({ value: i.id, label: itemTitle(i) }))
    .sort((a, b) => a.label.localeCompare(b.label));

/** Reviewable layers for the comments picker: the review STAC catalog items, so a comment lands on the
 *  same thread as the internal review viewer. */
export const useFetchReviewableLayers = (): { data: LayerOption[] } => {
  const { data } = useQuery({ ...reviewCatalogQueryOptions(), select: toOptions });
  return { data: data ?? [] };
};
