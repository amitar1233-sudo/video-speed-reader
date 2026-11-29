import type { Metadata } from "next";
import Landing from "@/views/Landing";

export const metadata: Metadata = {
  title: "Video Speed Reader — 三分鐘拿到影片逐字稿",
  description:
    "上傳影片，三分鐘內拿到逐字稿。Upload your video, get a clean transcript in three minutes.",
};

export default function Page() {
  return <Landing />;
}
