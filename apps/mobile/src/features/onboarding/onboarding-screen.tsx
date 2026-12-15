import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { haptics } from "@/lib/motion/haptics";

import { OnboardingPermissions } from "./onboarding-permissions";
import { ONBOARDING_SLIDES } from "./onboarding-slides";
import { useOnboardingStore } from "./onboarding.store";

const PAGE_COUNT = ONBOARDING_SLIDES.length + 1;
const LAST_PAGE = PAGE_COUNT - 1;

/**
 * First run: three swipeable pages on what Roadvant does for a driver, then
 * the phone settings location sharing needs. Skip jumps to that last page.
 */
export function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { completeOnboarding } = useOnboardingStore();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(0);
  const [page, setPage] = useState(0);
  const lastHapticPage = useRef(0);

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.set(event.contentOffset.x);
  });

  // Programmatic scrolls do not reliably report momentum end on Android.
  function showPage(next: number) {
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
    lastHapticPage.current = next;
    setPage(next);
  }

  const isLast = page === LAST_PAGE;

  return (
    <SafeAreaView className="bg-background flex-1">
      <View className="h-14 flex-row items-center justify-between px-5">
        <BrandMark />
        {isLast ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Skips to setting up your phone"
            hitSlop={8}
            onPress={() => showPage(LAST_PAGE)}
            className="bg-chip min-h-10 justify-center rounded-full px-4 active:opacity-70"
          >
            <AppText weight="semibold" className="text-label">
              Skip
            </AppText>
          </Pressable>
        )}
      </View>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width);

          if (next !== lastHapticPage.current) {
            lastHapticPage.current = next;
            haptics.selection();
          }

          setPage(next);
        }}
        className="flex-1"
      >
        {ONBOARDING_SLIDES.map(({ title, description, Visual }) => (
          <OnboardingPage
            key={title}
            width={width}
            title={title}
            description={description}
          >
            <View className="flex-1 items-center justify-center">
              <Visual />
            </View>
          </OnboardingPage>
        ))}
        <OnboardingPage
          width={width}
          title="Get your phone ready"
          description="Two settings keep your location flowing to the broker during a delivery. You can change them any time in Account."
        >
          <View className="flex-1 justify-center">
            <OnboardingPermissions />
          </View>
        </OnboardingPage>
      </Animated.ScrollView>
      <View className="gap-y-5 px-5 pt-2 pb-4">
        <View className="flex-row justify-center gap-x-1.5">
          {Array.from({ length: PAGE_COUNT }, (_, index) => (
            <PageDot
              key={index}
              index={index}
              scrollX={scrollX}
              width={width}
            />
          ))}
        </View>
        <Button
          size="large"
          title={isLast ? "Get started" : "Continue"}
          onPress={() => (isLast ? completeOnboarding() : showPage(page + 1))}
        />
      </View>
    </SafeAreaView>
  );
}

type OnboardingPageProps = {
  width: number;
  title: string;
  description: string;
  children: ReactNode;
};

function OnboardingPage({
  width,
  title,
  description,
  children,
}: OnboardingPageProps) {
  return (
    <View style={{ width }} className="gap-y-6 px-5 pb-2">
      {children}
      <View className="gap-y-2.5">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          className="text-[32px] leading-[36px] tracking-[-0.03em]"
        >
          {title}
        </AppText>
        <AppText className="text-muted-foreground text-[16px] leading-[23px]">
          {description}
        </AppText>
      </View>
    </View>
  );
}

type PageDotProps = {
  index: number;
  scrollX: SharedValue<number>;
  width: number;
};

/** Grows into a pill while its page is in view; follows the finger while swiping. */
function PageDot({ index, scrollX, width }: PageDotProps) {
  const dotStyle = useAnimatedStyle(() => {
    const position = scrollX.get() / width;

    const nearness = interpolate(
      Math.abs(position - index),
      [0, 1],
      [1, 0],
      Extrapolation.CLAMP
    );

    return { width: 6 + nearness * 16, opacity: 0.3 + nearness * 0.7 };
  });

  return (
    <Animated.View
      style={[{ height: 6, borderRadius: 3 }, dotStyle]}
      className="bg-foreground"
    />
  );
}
