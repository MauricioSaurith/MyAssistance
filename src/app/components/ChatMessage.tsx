import { motion } from "motion/react";
import { Bot, User } from "lucide-react";
import { ReactNode } from "react";

interface ChatMessageProps {
  type: "user" | "ai";
  content: string;
  card?: ReactNode;
}

export function ChatMessage({ type, content, card }: ChatMessageProps) {
  const isUser = type === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}
    >
      {/* Avatar */}
      <div
        className={`relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border md:h-10 md:w-10 ${
          isUser
            ? "border-[#ead7b5]/20 bg-[#ead7b5]/12"
            : "border-[#ead7b5]/28 bg-[#15100a]"
        }`}
      >
        {isUser ? (
          <User className="h-5 w-5 text-[#f4ead8]" />
        ) : (
          <Bot className="h-5 w-5 text-[#dec28b]" />
        )}
      </div>

      {/* Message */}
      <div className={`max-w-[86%] flex-1 sm:max-w-[78%] ${isUser ? "flex justify-end" : ""}`}>
        <div className="space-y-3">
          <motion.div
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            className={`relative rounded-lg p-4 ${
              isUser
                ? "luxury-primary-button"
                : "luxury-panel text-[#f4ead8]"
            }`}
          >
            <p className={`text-sm leading-relaxed ${isUser ? "text-[#100d09]" : "text-[#f4ead8]"}`}>
              {content}
            </p>
          </motion.div>

          {/* Optional card content */}
          {card && <div className="mt-3">{card}</div>}
        </div>
      </div>
    </motion.div>
  );
}
