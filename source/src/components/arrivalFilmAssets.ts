// Static Metro references, referenced lazily by the one-shot room player.
// 3 × 4 frames per sheet. Only the current and next page are mounted.
import type { ImageSourcePropType } from "react-native";

export const films: Record<"blazing_motorcycle", readonly ImageSourcePropType[]> = {
  blazing_motorcycle: [
    require("../../assets/entrances/films/bike-00.jpg"),
    require("../../assets/entrances/films/bike-01.jpg"),
    require("../../assets/entrances/films/bike-02.jpg"),
    require("../../assets/entrances/films/bike-03.jpg"),
    require("../../assets/entrances/films/bike-04.jpg"),
    require("../../assets/entrances/films/bike-05.jpg"),
    require("../../assets/entrances/films/bike-06.jpg"),
    require("../../assets/entrances/films/bike-07.jpg"),
    require("../../assets/entrances/films/bike-08.jpg"),
    require("../../assets/entrances/films/bike-09.jpg"),
    require("../../assets/entrances/films/bike-10.jpg"),
    require("../../assets/entrances/films/bike-11.jpg"),
    require("../../assets/entrances/films/bike-12.jpg"),
    require("../../assets/entrances/films/bike-13.jpg"),
    require("../../assets/entrances/films/bike-14.jpg"),
    require("../../assets/entrances/films/bike-15.jpg"),
  ],
};
