import { Image } from '@client/src/components/ui/image';

interface PhotoStripProps {
  photos: Array<{ id: string; url: string }>;
}

const PhotoStrip = ({ photos }: PhotoStripProps) => {
  if (!photos.length) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--noel-gold-line)] px-4 py-5 text-center text-xs tracking-wide text-[var(--noel-ivory-faint)]">
        相册还是空的，先去挂几张照片吧
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {photos.map((photo, index) => (
        <div
          key={photo.id}
          className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--noel-gold-line-strong)] bg-[var(--noel-ink-deep)] shadow-[0_6px_18px_rgb(0_0_0_/_0.45)] sm:h-16 sm:w-16"
        >
          <Image
            src={photo.url}
            alt={`已选照片 ${index + 1}`}
            width={64}
            height={64}
            className="h-full w-full object-cover"
          />
        </div>
      ))}
    </div>
  );
};

export default PhotoStrip;
