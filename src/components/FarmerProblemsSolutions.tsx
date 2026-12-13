import React from 'react';
import {
  ArrowRight,
  Calculator,
  Camera,
  IndianRupee,
  Mic,
  Scale,
  ShieldAlert,
  Store,
  TrendingUp,
  Truck,
} from 'lucide-react';
import type { Language, MainView } from '../types/mandi';

interface FarmerProblemsSolutionsProps {
  language: Language;
  onNavigate: (view: MainView) => void;
  onOpenVoice: () => void;
}

interface ProblemSolutionItem {
  id: string;
  number: string;
  problemTitle: string;
  farmerPain: string;
  solutionTitle: string;
  solutionDetail: string;
  actionLabel: string;
  targetView?: MainView;
  openVoice?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const HEADINGS: Record<Language, { eyebrow: string; title: string; subtitle: string }> = {
  en: {
    eyebrow: 'End-to-End Farmer Problem Solver',
    title: 'Every Crop-Selling Challenge Indian Farmers Face — Solved in One Place',
    subtitle:
      'From blind mandi pricing and solo truck costs to sudden vegetable spoilage and middleman deductions, KisanSetu addresses each challenge with clear daily rates and practical tools.',
  },
  hi: {
    eyebrow: 'किसान समस्या और समाधान मार्गदर्शिका',
    title: 'फसल बेचने की हर प्रमुख समस्या — और KisanSetu का सटीक समाधान',
    subtitle:
      'मंडी भाव की अनिश्चितता, महंगा अकेला परिवहन, सब्जियों का खराब होना और बिचौलियों की कटौती—हर चुनौती के लिए दैनिक भाव और व्यावहारिक टूल।',
  },
  te: {
    eyebrow: 'రైతుల సమస్యలు & పూర్తి పరిష్కారాలు',
    title: 'పంట అమ్మకంలో రైతులు ఎదుర్కొనే ప్రతి సమస్య — KisanSetu లో పరిష్కారం',
    subtitle:
      'మండి ధరల అస్పష్టత, అధిక రవాణా ఖర్చు, కూరగాయలు పాడవడం, మధ్యవర్తుల కోతలు — ప్రతి సమస్యకు స్పష్టమైన మండి ధరలు మరియు ఆచరణాత్మక సాధనాలతో పరిష్కారం.',
  },
};

const ITEMS_EN: ProblemSolutionItem[] = [
  {
    id: 'price-opacity',
    number: '01',
    problemTitle: 'Blind Pricing & Commission Agent Dependence',
    farmerPain:
      'Farmers often harvest and dispatch produce without knowing real daily APMC / eNAM rates in neighboring districts, losing ₹4–₹12/kg at the mandi gate.',
    solutionTitle: 'Daily Indian Mandi Price Board',
    solutionDetail:
      'Clear daily wholesale prices across Indian states, vegetables, grains, spices, groceries, and farm services in one place.',
    actionLabel: 'Explore Mandi Prices',
    targetView: 'markets',
    icon: IndianRupee,
  },
  {
    id: 'high-price-trap',
    number: '02',
    problemTitle: 'The “Highest Price Mandi” Profit Trap',
    farmerPain:
      'A distant metro mandi may quote ₹10/kg higher, but extra highway freight, loading, commission, and transit spoilage quietly wipe out the gain.',
    solutionTitle: 'Net Profit Market Comparison',
    solutionDetail:
      'Ranks every reporting mandi by true take-home net profit after real road distance, vehicle cost, commission, and spoilage loss — not misleading gross rate.',
    actionLabel: 'Compare Net Profit',
    targetView: 'compare',
    icon: Scale,
  },
  {
    id: 'solo-transport',
    number: '03',
    problemTitle: 'Unaffordable Solo Vehicle Hire for Small Lots',
    farmerPain:
      'Smallholder farmers with 300–800 kg loads pay full Tata Ace or LCV fare alone, eating 20–35% of harvest revenue before reaching the market.',
    solutionTitle: 'Shared Farm Transport & Driver Request Flow',
    solutionDetail:
      'Inspect highway routes on the map, check open kg space, request a vehicle heading to your mandi to accept your load, and split cost fairly by weight.',
    actionLabel: 'Find Shared Vehicle',
    targetView: 'transport',
    icon: Truck,
  },
  {
    id: 'spoilage-freshness',
    number: '04',
    problemTitle: 'Post-Harvest Spoilage & Freshness Loss in Transit',
    farmerPain:
      'Up to 15–25% of perishable vegetables bruise, wilt, or rot due to heat, gunny-sack compression, or misjudged transit time before reaching buyers.',
    solutionTitle: 'Crop Doctor Shelf-Life & Freshness Guide',
    solutionDetail:
      'Snap or upload produce before selling to know exact ambient, transit, and cold-storage freshness duration plus step-by-step preservation methods until sold.',
    actionLabel: 'Check Produce Freshness',
    targetView: 'crop_doctor',
    icon: Camera,
  },
  {
    id: 'quality-deductions',
    number: '05',
    problemTitle: 'Hidden Disease, Uneven Grading & Mandi Cuts',
    farmerPain:
      'Mixed crates containing even 10% blemished, diseased, or over-ripe pieces cause traders to downgrade the entire lot to Grade-C.',
    solutionTitle: 'AI Crop Health & Mandi Grade Inspector',
    solutionDetail:
      'Camera-based inspection detects pests, fungal spots, and ripeness defects early, telling you exactly what to treat, change, or sort out before packing.',
    actionLabel: 'Open Crop Doctor',
    targetView: 'crop_doctor',
    icon: ShieldAlert,
  },
  {
    id: 'hidden-expenses',
    number: '06',
    problemTitle: 'Unplanned Hamali, Packaging & Break-Even Risk',
    farmerPain:
      'Farmers rarely know their exact break-even ₹/kg after loading, crates, labour, commission, and spoilage, making it hard to reject lowball bids.',
    solutionTitle: 'Smart Profit, Spoilage & Break-Even Calculator',
    solutionDetail:
      'Calculates exact net profit, break-even ₹/kg floor price, local vs distant market gain, and shared transport savings—and saves plans right on your device.',
    actionLabel: 'Calculate Net Profit',
    targetView: 'profit',
    icon: Calculator,
  },
  {
    id: 'buyer-access',
    number: '07',
    problemTitle: 'No Direct Access to Bulk Wholesalers & Chains',
    farmerPain:
      'Selling only through traditional auction layers delays cash settlement and hides direct demand from supermarkets, exporters, and millers.',
    solutionTitle: 'Direct Bulk Buyers Marketplace',
    solutionDetail:
      'Browse real buyer requirements along your transport corridor, see target prices and payment terms, and send direct produce supply enquiries.',
    actionLabel: 'Browse Bulk Buyers',
    targetView: 'buyers',
    icon: Store,
  },
  {
    id: 'volatility-language',
    number: '08',
    problemTitle: 'Sudden Price Crashes & English-Only Software',
    farmerPain:
      'Complex dashboards in English and lack of multi-day price visibility prevent farmers from timing harvest dispatch or getting instant hands-free advice.',
    solutionTitle: 'Verified Price Trends & Telugu / Hindi / English Voice Desk',
    solutionDetail:
      'Track verified multi-day mandi movements and speak naturally in Telugu, Hindi, or English with the live hands-free Voice Advisor.',
    actionLabel: 'Talk to Voice Advisor',
    openVoice: true,
    icon: Mic,
  },
];

export const FarmerProblemsSolutions: React.FC<FarmerProblemsSolutionsProps> = ({
  language,
  onNavigate,
  onOpenVoice,
}) => {
  const heading = HEADINGS[language];

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 max-w-3xl">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800">
            {heading.eyebrow}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-stone-900">
            {heading.title}
          </h2>
          <p className="text-sm text-stone-600">{heading.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('trends')}
          className="self-start sm:self-auto text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>View Verified Multi-Day Trends</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {ITEMS_EN.map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.id}
              className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-emerald-700/50 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-900/10 text-emerald-900 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-mono-num text-xs font-bold text-stone-400">
                    PROBLEM {item.number}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-sm sm:text-base font-bold text-stone-900 leading-snug">
                    {item.problemTitle}
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">{item.farmerPain}</p>
                </div>

                <div className="pt-2.5 border-t border-stone-100 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                    Solution · {item.solutionTitle}
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">{item.solutionDetail}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (item.openVoice) {
                    onOpenVoice();
                  } else if (item.targetView) {
                    onNavigate(item.targetView);
                  }
                }}
                className="w-full min-h-[40px] inline-flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-emerald-950 bg-[#F4F1E8] hover:bg-emerald-900 hover:text-white rounded-xl transition-colors"
              >
                <span>{item.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
};
