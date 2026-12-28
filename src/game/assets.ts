export interface GameSprites {
  player: HTMLImageElement | null;
  aliens: [HTMLImageElement | null, HTMLImageElement | null, HTMLImageElement | null];
  earthBackdrop: HTMLImageElement | null;
  loaded: boolean;
}

const SPRITE_URLS = {
  player: '/sprites/player_fighter.webp',
  alien0: '/sprites/alien_saucer.webp',
  alien1: '/sprites/alien_viper.webp',
  alien2: '/sprites/alien_dreadnought.webp',
  earthBackdrop: '/sprites/earth_backdrop.webp',
} as const;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => resolve(img)).catch(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Preloads all photorealistic spacecraft sprites & orbital Earth backdrop
 * with progress callbacks for the inline boot screen.
 */
export async function loadGameSprites(
  onProgress?: (loadedCount: number, totalCount: number) => void,
): Promise<GameSprites> {
  const entries = [
    SPRITE_URLS.player,
    SPRITE_URLS.alien0,
    SPRITE_URLS.alien1,
    SPRITE_URLS.alien2,
    SPRITE_URLS.earthBackdrop,
  ];
  const total = entries.length;
  let done = 0;

  const loadedImages = await Promise.all(
    entries.map((url) =>
      loadImage(url).then((img) => {
        done += 1;
        onProgress?.(done, total);
        return img;
      }),
    ),
  );

  return {
    player: loadedImages[0],
    aliens: [loadedImages[1], loadedImages[2], loadedImages[3]],
    earthBackdrop: loadedImages[4],
    loaded: loadedImages.every((img) => img !== null),
  };
}
