import ForecastMap from "@/components/ForecastMap";

export const metadata = {
  title: "Historical Results",
  description: "Past election results by state, county and congressional district from 2008, every state legislative chamber from 2016, and which party controlled each seat.",
};

export default function HistoricalOverviewPage() {
  return <ForecastMap activeTab="historical" />;
}
