import React from "react";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { MembershipScreen } from "./MembershipScreen";
export function AristocracyScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Aristocracy">) {
  return <MembershipScreen kind="aristocracy" navigation={navigation} />;
}
