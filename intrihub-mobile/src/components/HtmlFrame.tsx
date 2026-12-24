import React, { forwardRef, useImperativeHandle, useRef } from "react";
import { Platform } from "react-native";
import { WebView, WebViewProps } from "react-native-webview";

export interface HtmlFrameHandle {
  /** Runs a script inside the page. */
  injectJavaScript: (script: string) => void;
}

interface HtmlFrameProps extends Omit<WebViewProps, "source" | "onLoadEnd" | "onMessage"> {
  html: string;
  baseUrl?: string;
  onLoadEnd?: () => void;
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
}

/** A page of our own HTML: a WebView on phones, a plain frame in the browser, where WebView does not exist. */
export const HtmlFrame = forwardRef<HtmlFrameHandle, HtmlFrameProps>(function HtmlFrame(
  { html, baseUrl, onLoadEnd, onMessage, ...rest },
  ref
) {
  const web = useRef<WebView<{}>>(null);
  const frame = useRef<any>(null);
  const latestMessage = useRef(onMessage);
  latestMessage.current = onMessage;

  useImperativeHandle(ref, () => ({
    injectJavaScript: (script) => {
      if (Platform.OS === "web") frame.current?.contentWindow?.eval(script);
      else web.current?.injectJavaScript(script);
    },
  }));

  if (Platform.OS === "web") {
    return React.createElement("iframe", {
      ref: frame,
      srcDoc: html,
      title: "Map",
      onLoad: () => {
        const page = frame.current?.contentWindow;
        if (page) page.ReactNativeWebView = { postMessage: (data: string) => latestMessage.current?.({ nativeEvent: { data } }) };
        onLoadEnd?.();
      },
      style: { border: 0, width: "100%", height: "100%" },
    });
  }
  return <WebView {...rest} ref={web} source={{ html, baseUrl }} onLoadEnd={() => onLoadEnd?.()} onMessage={onMessage} />;
});
