import { IconButton } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import "../../styles/containers.scss";
import "../../styles/borders.scss";
import { ReactNode } from "react";

interface Props {
  className?: string;
  children: ReactNode;
}

export default function CalendarCell({ className, children }: Props) {
  return (
    <div className={`${className} border_calendar_cell flex-container py-2`}>
      {children}
    </div>
  );
}

export function WeekDayAddButton() {
  return (
    <IconButton aria-label="delete" size="large" className="mx-auto">
      <AddIcon color="success" />
    </IconButton>
  );
}
