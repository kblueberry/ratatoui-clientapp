import { Icon } from "@mui/material";
import EggIcon from '@mui/icons-material/Egg';
import LunchDiningIcon from '@mui/icons-material/LunchDining';
import SetMealIcon from '@mui/icons-material/SetMeal';
import "../styles/containers.scss";

export default function MealType() {
  return <div className="container d-flex flex-row justify-content-around">
    <div className="flex_col_container">
      <Icon>
        <EggIcon></EggIcon>
      </Icon>
      <p>Breakfast</p>
    </div>
    <div className="flex_col_container">
      <Icon>
        <LunchDiningIcon></LunchDiningIcon>
      </Icon>
      <p>Lunch</p>
    </div>
    <div className="flex_col_container">
      <Icon>
        <SetMealIcon></SetMealIcon>
      </Icon>
      <p>Dinner</p>
    </div>
  </div>
}