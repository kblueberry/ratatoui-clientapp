import { Grid } from "@mui/material";
import WeekDay, { WeekDayAddButton } from "./WeekDay";
import MealType from "./MealType";
import styled from "styled-components";
import WeekDayLabel from "./WeekDayLabel";
import { useState } from "react";

const WeekdayStyled = styled(WeekDay)`
  border: none;
`;

export default function WeekCalendar() {
  const [days] = useState(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);

  return (
    <div className="p-4 mx-auto d-flex justify-content-start align-items-end">
      <div>
        <MealType></MealType>
        <Grid container>
          {Array.from(Array(28)).map((_, index) => {
            if (index === 0 || index % 4 === 0) {
              const dayNameToRender = days.shift() || "";
              return (
                <Grid item xs={2} key={index}>
                  <WeekdayStyled>
                    <WeekDayLabel name={dayNameToRender} />
                  </WeekdayStyled>
                </Grid>
              );
            }
            return (
              <Grid item xs={3} key={index}>
                <WeekDay>
                  <WeekDayAddButton />
                </WeekDay>
              </Grid>
            );
          })}
        </Grid>
      </div>
    </div>
  );
}
