import { useState, useEffect, useMemo } from 'react';
import { ExternalLink, Maximize2 } from 'lucide-react';
import { GROUNDWATER_PHOTO_BASE_URL } from '@/lib/constants';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { ExtendedFeature } from '@/components/maps/popups/types';

export const NO_IMAGE_PLACEHOLDER = 'no-image-available-new.png';

/**
 * Normalizes a groundwater feature's imagepath to an absolute URL.
 * Currently serves off Firebase Storage; easily redirected once migrated
 * to maps-assets CDN or public warehouse bucket.
 */
export function getGroundwaterImageUrl(imagepath: unknown): string | null {
    if (!imagepath || typeof imagepath !== 'string') return null;
    const trimmed = imagepath.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }
    const cleanPath = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
    const normalizedPath = cleanPath.startsWith('images/') ? cleanPath : `images/${cleanPath}`;
    return `${GROUNDWATER_PHOTO_BASE_URL}/${encodeURIComponent(normalizedPath)}?alt=media`;
}

interface GroundwaterFeatureImageProps {
    feature: ExtendedFeature;
}

/**
 * Displays a monitoring location or site area photo at the top of the feature card,
 * above the 'Zoom to Feature' button. If a monitoring location does not have a photo
 * or if loading fails, it displays the official UGS 'No Image Available' placeholder
 * matching the legacy Groundwater Monitoring Portal.
 */
export function GroundwaterFeatureImage({ feature }: GroundwaterFeatureImageProps) {
    const rawPath = (feature?.properties?.imagepath ?? feature?.properties?.imagePath ?? feature?.properties?.ImagePath) as unknown;

    // Monitoring locations show photo or fallback placeholder; other layers (e.g. site areas) only show if an image exists
    const isMonitoringLocation = Boolean(
        feature?.properties?.locationid ||
        feature?.properties?.locationtype ||
        feature?.properties?.altlocationid
    );

    const fallbackUrl = useMemo(() => getGroundwaterImageUrl(NO_IMAGE_PLACEHOLDER), []);
    const initialUrl = useMemo(() => {
        const photoUrl = getGroundwaterImageUrl(rawPath);
        if (photoUrl) return photoUrl;
        return isMonitoringLocation ? fallbackUrl : null;
    }, [rawPath, isMonitoringLocation, fallbackUrl]);

    const [currentUrl, setCurrentUrl] = useState<string | null>(initialUrl);
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);

    useEffect(() => {
        setCurrentUrl(initialUrl);
        setLoaded(false);
        setError(false);
    }, [initialUrl]);

    if (!currentUrl || error) return null;

    const isPlaceholder = currentUrl === fallbackUrl;

    const locationName = String(
        feature.properties?.locationname ||
        feature.properties?.name ||
        feature.properties?.locationid ||
        'Monitoring Location'
    );
    const description = feature.properties?.locationdesc || feature.properties?.sitedescription
        ? String(feature.properties?.locationdesc || feature.properties?.sitedescription)
        : undefined;

    return (
        <div className="w-full">
            <div className="relative w-full rounded-md overflow-hidden border border-border group bg-muted/20">
                {!loaded && (
                    <Skeleton className="absolute inset-0 w-full h-full rounded-md" />
                )}
                <button
                    type="button"
                    disabled={isPlaceholder}
                    onClick={(e) => {
                        if (isPlaceholder) return;
                        e.stopPropagation();
                        setDialogOpen(true);
                    }}
                    className={cn(
                        "relative w-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md overflow-hidden text-left",
                        isPlaceholder ? "cursor-default" : "cursor-pointer"
                    )}
                    aria-label={isPlaceholder ? locationName : `Enlarge photo of ${locationName}`}
                >
                    <img
                        src={currentUrl}
                        alt={locationName}
                        onLoad={() => setLoaded(true)}
                        onError={() => {
                            if (!isPlaceholder && fallbackUrl && currentUrl !== fallbackUrl) {
                                setLoaded(false);
                                setCurrentUrl(fallbackUrl);
                            } else {
                                setError(true);
                            }
                        }}
                        className={cn(
                            "w-full max-h-56 transition-all duration-200",
                            isPlaceholder ? "object-contain p-4 bg-muted/10 h-44" : "object-cover group-hover:scale-[1.02]",
                            !loaded ? "opacity-0 h-44" : "opacity-100"
                        )}
                    />
                    {loaded && !isPlaceholder && (
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-end justify-end p-2 opacity-0 group-hover:opacity-100">
                            <span className="bg-background/90 text-foreground text-xs px-2 py-1 rounded shadow flex items-center gap-1 font-medium pointer-events-none">
                                <Maximize2 className="h-3 w-3" />
                                <span>Enlarge</span>
                            </span>
                        </div>
                    )}
                </button>
            </div>

            {!isPlaceholder && (
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogContent className="max-w-3xl p-4 sm:p-6">
                        <DialogHeader>
                            <DialogTitle className="flex items-center justify-between text-base sm:text-lg pr-6">
                                <span>{locationName}</span>
                                <a
                                    href={currentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-primary hover:underline flex items-center gap-1 font-normal"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <span>Open full resolution</span>
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            </DialogTitle>
                            {description && (
                                <DialogDescription className="text-xs text-muted-foreground">
                                    {description}
                                </DialogDescription>
                            )}
                        </DialogHeader>
                        <div className="mt-2 flex items-center justify-center bg-black/5 dark:bg-black/40 rounded-lg overflow-hidden max-h-[70vh]">
                            <img
                                src={currentUrl}
                                alt={locationName}
                                className="max-h-[70vh] w-auto max-w-full object-contain rounded"
                            />
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
