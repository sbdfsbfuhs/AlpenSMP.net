type CaptionShot = {
  caption: string;
  imageUrl: string;
  captionSource?: string;
};

type CaptionReview = {
  imageUrl?: string;
  text: string;
};

const LEGACY_CAPTION_LIMIT = 120;

export function communityShotCaption(shot: CaptionShot, reviews: readonly CaptionReview[]) {
  if (shot.captionSource || shot.caption.length !== LEGACY_CAPTION_LIMIT) return shot.caption;
  const review = reviews.find((item) => item.imageUrl === shot.imageUrl);
  if (
    review &&
    review.text.length > shot.caption.length &&
    review.text.startsWith(shot.caption)
  ) {
    return review.text;
  }
  return shot.caption;
}
