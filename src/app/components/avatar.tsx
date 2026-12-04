import Image from "next/image";

export function Avatar({
  name,
  src,
  size = "regular",
}: {
  name: string;
  src: string | null;
  size?: "small" | "regular" | "large";
}) {
  return (
    <span className={`avatar avatar-${size}`} aria-hidden="true">
      {src ? (
        <Image src={src} alt="" width={56} height={56} unoptimized />
      ) : (
        name.trim().slice(0, 1).toUpperCase() || "?"
      )}
    </span>
  );
}
