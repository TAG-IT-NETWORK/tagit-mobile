import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AskHomeScreen } from "../screens/AskHomeScreen";
import { ChatScreen } from "../screens/ChatScreen";
import { ASK_COPY } from "../chat/copy";
import { threadKey } from "../chat/threads";
import { colors } from "../theme/colors";
import type { AskStackParamList } from "./types";

const Stack = createNativeStackNavigator<AskStackParamList>();

export function AskStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="AskHome" component={AskHomeScreen} options={{ headerShown: false, title: ASK_COPY.tabTitle }} />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        // One screen per conversation: opening another item's chat never
        // reuses the screen (and the answer in flight) of the one before.
        getId={({ params }) => threadKey(params?.assetTokenId)}
        options={{ title: ASK_COPY.tabTitle }}
      />
    </Stack.Navigator>
  );
}
