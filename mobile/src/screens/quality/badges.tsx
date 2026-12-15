// Kalite rozetleri: numune durumu, karar ve onay durumu (web'deki renklerin karşılığı).
import { StyleSheet, Text, View } from "react-native";
import type { ApprovalStatus, DecisionType, SampleStatus, SpecStatus } from "../../api/quality";
import { t } from "../../strings";
import { colors, radius } from "../../theme";

const q = t.qc;

type Tone = "neutral" | "accent" | "warning" | "danger";

const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.surfaceHigh, fg: colors.text },
  accent: { bg: colors.accentSoft, fg: colors.accent },
  warning: { bg: colors.warningBg, fg: colors.warning },
  danger: { bg: colors.dangerBg, fg: colors.danger },
};

export function Badge({
  text,
  tone = "neutral",
  testID,
}: {
  text: string;
  tone?: Tone;
  testID?: string;
}) {
  const { bg, fg } = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} testID={testID}>
      <Text style={[styles.text, { color: fg }]}>{text}</Text>
    </View>
  );
}

const SAMPLE_TONE: Record<SampleStatus, Tone> = {
  PENDING: "neutral",
  IN_TEST: "neutral",
  AWAITING_APPROVAL: "warning",
  DECIDED: "accent",
  CANCELLED: "neutral",
};

const DECISION_TONE: Record<DecisionType, Tone> = {
  RELEASE: "accent",
  CONDITIONAL_RELEASE: "accent",
  REWORK: "warning",
  REJECT: "danger",
};

const APPROVAL_TONE: Record<ApprovalStatus, Tone> = {
  NOT_REQUIRED: "neutral",
  PENDING: "warning",
  APPROVED: "accent",
  REFUSED: "danger",
};

const SPEC_TONE: Record<SpecStatus, Tone> = {
  DRAFT: "warning",
  APPROVED: "accent",
  OBSOLETE: "neutral",
};

export function SpecStatusBadge({ status }: { status: SpecStatus }) {
  return <Badge text={q.specStatus[status] ?? status} tone={SPEC_TONE[status]} />;
}

export function SampleStatusBadge({ status }: { status: SampleStatus }) {
  return <Badge text={q.sampleStatus[status] ?? status} tone={SAMPLE_TONE[status]} />;
}

export function DecisionBadge({ decision, label }: { decision: DecisionType; label?: string }) {
  return <Badge text={label ?? q.decision[decision] ?? decision} tone={DECISION_TONE[decision]} />;
}

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  return <Badge text={q.approval[status] ?? status} tone={APPROVAL_TONE[status]} />;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  text: { fontSize: 12, fontWeight: "600" },
});
