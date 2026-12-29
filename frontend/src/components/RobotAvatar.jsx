import { Bot } from 'lucide-react'

export function RobotAvatar({ active = false, small = false }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center ${
        small ? 'h-12 w-12' : 'h-28 w-28'
      }`}
    >
      <div
        className={`absolute inset-0 rounded-full bg-cyan-400/20 blur-2xl ${
          active ? 'animate-pulse' : ''
        }`}
      />

      <div
        className={`absolute inset-1 rounded-full border border-cyan-400/30 ${
          active ? 'animate-spin' : ''
        }`}
        style={{ animationDuration: '12s' }}
      />

      <div className="absolute inset-3 rounded-full border border-dashed border-blue-400/30" />

      <div
        className={`relative flex items-center justify-center rounded-full border border-cyan-300/50 bg-gradient-to-br from-[#164B72] via-[#123154] to-[#10182F] text-cyan-300 shadow-[0_0_35px_rgba(34,211,238,0.25)] ${
          small ? 'h-9 w-9' : 'h-20 w-20'
        } ${active ? 'animate-pulse' : ''}`}
      >
        <Bot size={small ? 23 : 43} strokeWidth={1.6} />
      </div>

      <span className="absolute right-2 top-3 h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22D3EE]" />
      <span className="absolute bottom-3 left-2 h-1.5 w-1.5 rounded-full bg-blue-400 shadow-[0_0_10px_#60A5FA]" />
    </div>
  )
}
