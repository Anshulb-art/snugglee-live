import { BrandLogo } from './BrandLogo';
import React from "react";
import { Text, View } from "react-native";
import { Button, useScreenStyles } from "./ScreenKit";
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    if (__DEV__) console.error("Snugglee screen error:", error.name, error.message);
  }
  render() {
    if (this.state.failed)
      return <Recovery onRetry={() => this.setState({failed:false})}/>;
    return this.props.children;
  }
}

function Recovery({onRetry}: {onRetry:()=>void}){
  const ui = useScreenStyles();

      return (
        <View style={[ui.root, { padding: 24, justifyContent: "center" }]}>
          <BrandLogo height={96} style={{ marginBottom: 20 }} />
          <Text style={ui.heading}>This screen could not open</Text>
          <Text style={ui.text}>
            Try opening it again. If the issue continues, restart Snugglee and
            contact support.
          </Text>
          <Button
            title="Try again"
            onPress={onRetry}
          />
        </View>
      );
}
