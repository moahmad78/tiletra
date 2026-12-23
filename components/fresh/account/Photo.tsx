"use client";

import { Pencil } from "lucide-react";
import { toast } from "sonner";
import UserAvatar from "@/components/ui/UserAvatar";
import { useAuthStore } from "@/lib/auth-store";

const SIDE = 400;

/** Cuts the photo to a small square, so any phone photo can be saved. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const cut = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = Math.min(SIDE, cut);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, (img.width - cut) / 2, (img.height - cut) / 2, cut, cut, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/jpeg", 0.85);
}

/** Profile photo with the edit pencil on it. */
export default function Photo({ size }: { size: number }) {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const change = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const r = await updateProfile({ avatar: await shrink(file) });
      if (r.success) toast.success("Photo saved");
      else toast.error(r.message || "Could not save the photo.");
    } catch { toast.error("This photo cannot be opened. Please use a JPG or PNG."); }
  };
  return (
    <label className="f-dpe">
      <UserAvatar src={user?.avatar} name={user?.name} email={user?.email} size={size} className="f-big2" />
      <i><Pencil className="f-i" /></i>
      <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Change photo" onChange={change} />
    </label>
  );
}
