import { Message } from "@/model/User";
import { Role } from "@/lib/prompts";

export interface ApiResponse {
  success: boolean;
  message: string;
  isAcceptingMessages?: boolean;
  role?: Role;
  ageConfirmed?: boolean;
  messages?: Array<Message>;
  total?: number;
  hasMore?: boolean;
  deleted?: number;
}
