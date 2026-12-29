import type { Catalog } from "../../providers/types";

export const catalog: Catalog[] = [
  { title: "Featured", filter: "/api/ts/roomlist/room-list/?limit=90" },
  { title: "Female", filter: "/api/ts/roomlist/room-list/?genders=f&limit=90" },
  { title: "Male", filter: "/api/ts/roomlist/room-list/?genders=m&limit=90" },
  { title: "Couples", filter: "/api/ts/roomlist/room-list/?genders=c&limit=90" },
  { title: "Trans", filter: "/api/ts/roomlist/room-list/?genders=t&limit=90" },
];
