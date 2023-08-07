import { IconButton } from "@mui/material";
import AddIcon from '@mui/icons-material/Add';
import "../styles/containers.scss";
import "../styles/borders.scss";

export default function WeekDay() {
  return <div className="border_calendar_cell flex-container">
    <IconButton aria-label="delete" size="large" className="mx-auto">
      <AddIcon color="success" />
    </IconButton>
  </div>
}