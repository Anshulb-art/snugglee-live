import React from "react";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { MembershipScreen } from "./MembershipScreen";
export function VIPScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "VIP">) {
  return <MembershipScreen kind="vip" navigation={navigation} />;
}
