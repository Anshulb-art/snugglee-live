import React from "react";
import { View } from "react-native";
import { BoardProps, GamePresentationProvider, ScoreRow, ui } from "./BoardPrimitives";
import { PoolBoard } from "./PoolBoard";
import { CarromBoard } from "./CarromBoard";
import { SocialBoards } from "./SocialBoards";
import { RaceBoard, SeaBoard, TableBoards } from "./TableBoards";
import { ArcadeBoards } from "./ArcadeBoards";
export function ExpandedBoard(props: BoardProps) {
  const key = props.table.game_key;
  return (
    <GamePresentationProvider game={key}>
    <View style={ui.panel}>
      {props.table.status !== "running" &&
      key !== "ludo" &&
      key !== "carrom" &&
      key !== "pool" &&
      key !== "checkers" &&
      key !== "crazy8" &&
      key !== "dominoes" &&
      key !== "snakes" &&
      key !== "spy" ? (
        <ScoreRow table={props.table} />
      ) : null}
      {key === "pool" ? (
        <PoolBoard {...props} />
      ) : key === "carrom" ? (
        <CarromBoard {...props} />
      ) : key === "draw" || key === "spy" ? (
        <SocialBoards {...props} />
      ) : key === "ludo" || key === "snakes" ? (
        <RaceBoard {...props} />
      ) : key === "seabattle" ? (
        <SeaBoard {...props} />
      ) : [
          "checkers",
          "mancala",
          "dominoes",
          "crazy8",
          "hearts",
          "spades",
        ].includes(key) ? (
        <TableBoards {...props} />
      ) : (
        <ArcadeBoards {...props} />
      )}
    </View>
    </GamePresentationProvider>
  );
}
