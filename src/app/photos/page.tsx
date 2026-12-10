import type { Metadata } from "next";
import PhotoPool from "@/components/PhotoPool";

export const metadata: Metadata = {
  title: "Event photos · MeetGraph",
  description: "Browse and share photos from the event in one common pool.",
};

export default function PhotosPage() {
  return <PhotoPool />;
}
